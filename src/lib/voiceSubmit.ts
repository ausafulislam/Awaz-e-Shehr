'use client';

import type { ChannelId } from '@/config/directory';
import { channelIdsMatch, normalizeChannelIds } from '@/lib/confirmation';
import { readGmailSession } from '@/lib/gmailSession';
import { checkHazardInText, formatSafeWhatsAppText, maskConsumerNumber } from '@/lib/hazard';
import { agentService, gmailService, whatsappService } from '@/services';
import { ApiClientError, apiFetch } from '@/services/apiClient';
import type { ServerComplaintPayload } from '@/services/interfaces';
import {
  computeComplaintDraftHash,
  useAwazStore,
  type VoiceSubmissionResult,
} from '@/store/useAwazStore';
import type {
  ChannelChoice,
  ComplaintRecord,
  ComplaintStatusLabel,
} from '@/types/awaz';

let inFlightKey: string | null = null;

function channelIdsToChoice(channelIds: readonly ChannelId[]): ChannelChoice {
  const norm = normalizeChannelIds(channelIds);
  if (norm.includes('ke_email') && norm.includes('ke_whatsapp')) return 'both';
  if (norm.includes('ke_whatsapp')) return 'whatsapp';
  return 'email';
}

function hasValidClientGmailToken(): boolean {
  const state = useAwazStore.getState();
  if (state.useMocks) return true;
  const expiredInMemory =
    state.gmailTokenExpiresAt !== null && Date.now() >= state.gmailTokenExpiresAt - 30_000;
  if (state.gmailAccessToken && !expiredInMemory) {
    return true;
  }
  if (state.user) {
    const stored = readGmailSession(state.user.uid);
    if (stored?.accessToken) return true;
  }
  return false;
}

export interface SubmitOutcomeForModel {
  ok: boolean;
  email?: 'sent' | 'reconnect_needed' | 'failed';
  whatsapp?: 'opened' | 'tap_required' | 'failed';
  saved: boolean;
  error?: string;
}

export async function executeConfirmedSubmit(params: {
  channelIds?: readonly string[];
  triggerSource: 'voice_tool' | 'text_tool' | 'button';
  complaintIdHint?: string;
}): Promise<SubmitOutcomeForModel> {
  const store = useAwazStore.getState();
  const { fields, language, user, useMocks, transcript, saveTranscriptOptIn } = store;

  // 1. Deterministic hazard check always wins
  const fieldsHazard = checkHazardInText(
    [fields.area, fields.startedAt, fields.summary, fields.hazardNote].filter(Boolean).join(' ')
  );
  if (fields.hazardDetected || store.hazardOverlayOpen || fieldsHazard.hazard) {
    store.updateFields({
      hazardDetected: true,
      hazardNote: fields.hazardNote ?? fieldsHazard.matchedTerm,
    });
    store.setPendingConfirmation(null);
    store.setHazardOverlayOpen(true);
    return {
      ok: false,
      saved: false,
      error: 'Electrical hazard detected. Sending is blocked — stay away and call 118.',
    };
  }

  // 2. Validate required intake fields
  if (!fields.category || !fields.area?.trim() || !fields.startedAt?.trim() || !fields.impact) {
    return {
      ok: false,
      saved: false,
      error: 'Complaint details are still incomplete. Collect category, area, start time, and impact first.',
    };
  }

  const draftHash = computeComplaintDraftHash(fields);
  const submitUid = user?.uid ?? (useMocks ? 'demo-user-karachi-01' : '');
  const flightKey = `${submitUid}:${draftHash}`;
  const requestedChannels = normalizeChannelIds(
    params.channelIds ?? store.pendingConfirmation?.channelIds ?? ['ke_email']
  );

  // 3. Confirmation lock for AI-triggered submissions
  if (params.triggerSource !== 'button') {
    const pending = store.pendingConfirmation;
    if (!pending || pending.draftHash !== draftHash) {
      return {
        ok: false,
        saved: false,
        error: 'Ask the user for confirmation after reading back the summary first.',
      };
    }
    if (!pending.readbackCompleted || !pending.confirmed) {
      return {
        ok: false,
        saved: false,
        error: 'Wait for the user to explicitly say yes to sending before calling submit_complaint.',
      };
    }
    if (!channelIdsMatch(requestedChannels, pending.channelIds)) {
      return {
        ok: false,
        saved: false,
        error: 'Channel mismatch with user-confirmed channels.',
      };
    }
  } else {
    store.setPendingConfirmation({
      draftHash,
      channelIds: requestedChannels,
      confirmed: true,
      readbackCompleted: true,
      status: 'confirmed',
    });
  }

  // 4. Synchronous idempotency guard against double tool calls or double taps
  if (inFlightKey === flightKey) {
    return {
      ok: false,
      saved: Boolean(store.voiceSubmissionResult?.complaint),
      error: 'Submission is already in progress.',
    };
  }

  const prevResult = store.voiceSubmissionResult;
  if (
    prevResult &&
    prevResult.draftHash === draftHash &&
    !prevResult.gmailReconnectNeeded &&
    !prevResult.offlineRetryPending &&
    prevResult.emailStatus !== 'failed' &&
    prevResult.whatsappStatus !== 'failed' &&
    channelIdsMatch(requestedChannels, prevResult.channelIds)
  ) {
    return {
      ok: true,
      ...(prevResult.emailStatus ? { email: prevResult.emailStatus } : {}),
      ...(prevResult.whatsappStatus ? { whatsapp: prevResult.whatsappStatus } : {}),
      saved: Boolean(prevResult.complaint),
    };
  }

  // 5. Offline protection: preserve confirmed draft for retry without faking sent status
  if (store.isOffline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    const localComposed = agentService.composeReport(
      fields,
      language,
      user?.displayName
    );
    const safeWaOffline = formatSafeWhatsAppText(localComposed.whatsappText);
    store.setPendingConfirmation({
      draftHash,
      channelIds: requestedChannels,
      confirmed: true,
      readbackCompleted: true,
      status: 'confirmed',
    });
    store.setVoiceSubmissionResult({
      draftHash,
      channelIds: requestedChannels,
      statuses: [],
      complaint: prevResult?.draftHash === draftHash ? prevResult.complaint : null,
      whatsappUrl: null,
      whatsappTruncated: safeWaOffline.truncated,
      gmailReconnectNeeded: false,
      offlineRetryPending: true,
      errorMessage:
        language === 'ur'
          ? 'انٹرنیٹ رابطہ منقطع ہے۔ آپ کی تصدیق شدہ شکایت محفوظ ہے — آن لائن آنے پر دوبارہ بھیجیں۔'
          : 'Connection lost. Your confirmed complaint is preserved — tap Retry send when back online.',
      reportSubject: localComposed.emailSubject,
      reportBody: localComposed.emailBody,
      whatsappText: safeWaOffline.text,
    });
    return {
      ok: false,
      saved: false,
      error: 'Offline: cannot send right now. Your confirmed draft is preserved for retry.',
    };
  }

  inFlightKey = flightKey;
  store.setPendingConfirmation({
    draftHash,
    channelIds: requestedChannels,
    confirmed: true,
    readbackCompleted: true,
    status: 'submitting',
  });

  try {
    // 6. Compose English report (using server translation helper in real mode)
    let composed = agentService.composeReport(fields, language, user?.displayName);
    if (!useMocks) {
      try {
        const composedResp = await apiFetch<{
          ok: boolean;
          hazardTriggered?: boolean;
          matchedTerm?: string | null;
          report?: {
            emailSubject: string;
            emailBody: string;
            whatsappText: string;
          };
        }>('/api/tools/compose_report', {
          method: 'POST',
          body: JSON.stringify({
            category: fields.category,
            area: fields.area.trim(),
            startedAt: fields.startedAt.trim(),
            impact: fields.impact,
            consumerNumber: fields.consumerNumber ?? null,
            summary:
              fields.summary?.trim() ||
              `${fields.category} in ${fields.area.trim()} (${fields.startedAt.trim()})`,
            language,
          }),
        });
        if (composedResp.hazardTriggered) {
          useAwazStore.getState().updateFields({
            hazardDetected: true,
            hazardNote: composedResp.matchedTerm ?? 'electrical hazard',
          });
          useAwazStore.getState().setPendingConfirmation(null);
          useAwazStore.getState().setHazardOverlayOpen(true);
          return {
            ok: false,
            saved: false,
            error: 'Electrical hazard detected. Sending blocked.',
          };
        }
        if (composedResp.report) {
          composed = composedResp.report;
        }
      } catch {
        // Fallback to client English composition if compose_report route is transient
      }
    }

    const composedHazard = checkHazardInText(
      `${composed.emailSubject}\n${composed.emailBody}\n${composed.whatsappText}`
    );
    if (composedHazard.hazard) {
      useAwazStore.getState().updateFields({
        hazardDetected: true,
        hazardNote: composedHazard.matchedTerm,
      });
      useAwazStore.getState().setPendingConfirmation(null);
      useAwazStore.getState().setHazardOverlayOpen(true);
      return {
        ok: false,
        saved: false,
        error: 'Electrical hazard detected in composed report. Sending blocked.',
      };
    }

    const whatsappSafe = formatSafeWhatsAppText(composed.whatsappText);
    const choice = channelIdsToChoice(requestedChannels);
    const wantsEmail = requestedChannels.includes('ke_email');
    const wantsWhatsapp = requestedChannels.includes('ke_whatsapp');

    const basePayload: ServerComplaintPayload & {
      hazardFlag: boolean;
      consumerRefMasked: string | null;
    } = {
      category: fields.category,
      categoryConfidence: fields.categoryConfidence ?? 0.94,
      area: fields.area.trim(),
      startedAt: fields.startedAt.trim(),
      impact: fields.impact,
      consumerNumber: fields.consumerNumber ?? null,
      consumerRefMasked: maskConsumerNumber(fields.consumerNumber) ?? null,
      hazardFlag: false,
      summary:
        fields.summary?.trim() ||
        `${fields.category} in ${fields.area.trim()} (${fields.startedAt.trim()})`,
      reportText: choice === 'whatsapp' ? whatsappSafe.text : composed.emailBody,
      emailSubject: composed.emailSubject,
      channelChoice: choice,
      channelIds: [...requestedChannels],
      ...(saveTranscriptOptIn && transcript.length > 0
        ? {
            saveTranscriptOptIn: true,
            transcript: transcript.map((m) => ({
              sender: m.sender,
              text: m.text,
              isUrdu: m.isUrdu,
              timestamp: m.timestamp,
            })),
          }
        : {}),
    };

    let complaintRecord: ComplaintRecord | null =
      params.complaintIdHint && prevResult?.complaint?.id === params.complaintIdHint
        ? prevResult.complaint
        : prevResult?.draftHash === draftHash
        ? prevResult.complaint
        : null;
    let complaintId = params.complaintIdHint ?? complaintRecord?.id;

    let emailStatus: VoiceSubmissionResult['emailStatus'];
    let whatsappStatus: VoiceSubmissionResult['whatsappStatus'];
    let whatsappUrl: string | null = prevResult?.draftHash === draftHash ? prevResult.whatsappUrl : null;
    let gmailReconnectNeeded = false;
    let errorMessage: string | null = null;
    const statuses: ComplaintStatusLabel[] = complaintRecord?.statuses
      ? [...complaintRecord.statuses]
      : ['Draft created'];

    const mergeStatus = (status: ComplaintStatusLabel) => {
      if (!statuses.includes(status)) {
        statuses.push(status);
      }
    };

    // Skip already completed email when resuming after Gmail reconnect
    const emailAlreadySent =
      prevResult?.draftHash === draftHash && prevResult.emailStatus === 'sent';
    if (emailAlreadySent) {
      emailStatus = 'sent';
    }

    // 7. Execute Email channel
    if (wantsEmail && !emailAlreadySent) {
      if (!hasValidClientGmailToken()) {
        await useAwazStore.getState().disconnectGmail();
        if (!complaintId) {
          try {
            const draftSaved = await useAwazStore.getState().saveNewComplaint({
              ...basePayload,
              status: 'Draft created',
              statuses: ['Draft created'],
            });
            complaintRecord = draftSaved;
            complaintId = draftSaved.id;
          } catch {
            // Non-blocking if draft creation fails
          }
        }
        emailStatus = 'reconnect_needed';
        gmailReconnectNeeded = true;
        errorMessage =
          language === 'ur'
            ? 'جی میل کی اجازت کی مدت ختم ہو گئی ہے۔ دوبارہ منسلک کریں پر ٹیپ کریں۔'
            : 'Gmail connection expired. Tap Reconnect Gmail to send your complaint.';

        useAwazStore.getState().setPendingConfirmation({
          draftHash,
          channelIds: requestedChannels,
          confirmed: true,
          readbackCompleted: true,
          status: 'confirmed',
        });
        useAwazStore.getState().setVoiceSubmissionResult({
          draftHash,
          channelIds: requestedChannels,
          emailStatus,
          whatsappStatus,
          statuses,
          complaint: complaintRecord,
          whatsappUrl,
          whatsappTruncated: whatsappSafe.truncated,
          gmailReconnectNeeded: true,
          offlineRetryPending: false,
          errorMessage,
          reportSubject: composed.emailSubject,
          reportBody: composed.emailBody,
          whatsappText: whatsappSafe.text,
        });

        return {
          ok: false,
          email: 'reconnect_needed',
          saved: Boolean(complaintRecord),
          error: errorMessage,
        };
      }

      try {
        const approval = await gmailService.issueApproval({
          channelId: 'ke_email',
          subject: composed.emailSubject,
          body: composed.emailBody,
        });
        const sendRes = await gmailService.sendEmail({
          channelId: 'ke_email',
          subject: composed.emailSubject,
          body: composed.emailBody,
          approvalToken: approval.approvalToken,
          complaintId,
          complaintPayload: complaintId ? undefined : basePayload,
        });

        if (sendRes.complaint) {
          complaintRecord = sendRes.complaint;
          complaintId = sendRes.complaint.id;
          useAwazStore.getState().upsertComplaintResult(sendRes.complaint);
        } else {
          mergeStatus('Email sent from your Gmail');
          const created = await useAwazStore.getState().saveNewComplaint({
            ...basePayload,
            status: 'Email sent from your Gmail',
            statuses: [...statuses],
            gmailMessageId: sendRes.messageId,
          });
          complaintRecord = created;
          complaintId = created.id;
        }
        mergeStatus('Email sent from your Gmail');
        emailStatus = 'sent';
      } catch (err) {
        if (err instanceof ApiClientError && err.code === 'GMAIL_REAUTH_REQUIRED') {
          await useAwazStore.getState().disconnectGmail();
          if (!complaintId) {
            try {
              const draftSaved = await useAwazStore.getState().saveNewComplaint({
                ...basePayload,
                status: 'Draft created',
                statuses: ['Draft created'],
              });
              complaintRecord = draftSaved;
              complaintId = draftSaved.id;
            } catch {
              // ignore
            }
          }
          emailStatus = 'reconnect_needed';
          gmailReconnectNeeded = true;
          errorMessage = err.message;
          useAwazStore.getState().setPendingConfirmation({
            draftHash,
            channelIds: requestedChannels,
            confirmed: true,
            readbackCompleted: true,
            status: 'confirmed',
          });
          useAwazStore.getState().setVoiceSubmissionResult({
            draftHash,
            channelIds: requestedChannels,
            emailStatus,
            whatsappStatus,
            statuses,
            complaint: complaintRecord,
            whatsappUrl,
            whatsappTruncated: whatsappSafe.truncated,
            gmailReconnectNeeded: true,
            offlineRetryPending: false,
            errorMessage,
            reportSubject: composed.emailSubject,
            reportBody: composed.emailBody,
            whatsappText: whatsappSafe.text,
          });
          return {
            ok: false,
            email: 'reconnect_needed',
            saved: Boolean(complaintRecord),
            error: err.message,
          };
        }

        emailStatus = 'failed';
        errorMessage =
          err instanceof Error ? err.message : 'Could not send email via Gmail.';
        if (!complaintId) {
          try {
            const draftSaved = await useAwazStore.getState().saveNewComplaint({
              ...basePayload,
              status: 'Draft created',
              statuses: ['Draft created'],
            });
            complaintRecord = draftSaved;
            complaintId = draftSaved.id;
          } catch {
            // ignore
          }
        }
      }
    }

    // 8. Execute WhatsApp channel (only mark WhatsApp opened if window.open succeeds)
    const waAlreadyOpened =
      prevResult?.draftHash === draftHash && prevResult.whatsappStatus === 'opened';
    if (waAlreadyOpened) {
      whatsappStatus = 'opened';
    }

    if (wantsWhatsapp && !waAlreadyOpened) {
      try {
        const waApproval = await gmailService.issueApproval({
          channelId: 'ke_whatsapp',
          subject: '',
          body: whatsappSafe.text,
        });
        const waRes = await whatsappService.openWhatsApp({
          channelId: 'ke_whatsapp',
          text: whatsappSafe.text,
          approvalToken: waApproval.approvalToken,
          complaintId,
          complaintPayload: complaintId ? undefined : basePayload,
          deferStatus: true,
        });
        whatsappUrl = waRes.url;
        useAwazStore.getState().setLastWhatsappUrl(waRes.url);

        if (waRes.complaint) {
          complaintRecord = waRes.complaint;
          complaintId = waRes.complaint.id;
          useAwazStore.getState().upsertComplaintResult(waRes.complaint, waRes.url);
        } else if (!complaintId) {
          const draftSaved = await useAwazStore.getState().saveNewComplaint({
            ...basePayload,
            status: 'Draft created',
            statuses: ['Draft created'],
          });
          complaintRecord = draftSaved;
          complaintId = draftSaved.id;
        }

        const popupWin =
          typeof window !== 'undefined'
            ? window.open(waRes.url, '_blank', 'noopener,noreferrer')
            : null;

        if (popupWin) {
          useAwazStore.getState().setWhatsappPopupBlocked(false);
          if (complaintId) {
            await useAwazStore.getState().updateComplaintRecord(complaintId, {
              markWhatsappOpened: true,
              status: 'WhatsApp opened',
            });
            const updatedRecord =
              useAwazStore
                .getState()
                .complaints.find((c) => c.id === complaintId) ?? complaintRecord;
            if (updatedRecord) {
              complaintRecord = updatedRecord;
            }
          }
          mergeStatus('WhatsApp opened');
          whatsappStatus = 'opened';
        } else {
          useAwazStore.getState().setWhatsappPopupBlocked(true);
          whatsappStatus = 'tap_required';
        }
      } catch (err) {
        whatsappStatus = 'failed';
        errorMessage =
          errorMessage ||
          (err instanceof Error ? err.message : 'Could not prepare WhatsApp link.');
      }
    }

    const finalStatuses = complaintRecord?.statuses?.length
      ? complaintRecord.statuses
      : statuses;

    const allSucceeded =
      (!wantsEmail || emailStatus === 'sent') &&
      (!wantsWhatsapp || whatsappStatus === 'opened');

    useAwazStore.getState().setPendingConfirmation({
      draftHash,
      channelIds: requestedChannels,
      confirmed: true,
      readbackCompleted: true,
      status: allSucceeded || whatsappStatus === 'tap_required' ? 'completed' : 'confirmed',
    });

    const result: VoiceSubmissionResult = {
      draftHash,
      channelIds: requestedChannels,
      emailStatus,
      whatsappStatus,
      statuses: finalStatuses,
      complaint: complaintRecord,
      whatsappUrl,
      whatsappTruncated: whatsappSafe.truncated,
      gmailReconnectNeeded,
      offlineRetryPending: false,
      errorMessage,
      reportSubject: composed.emailSubject,
      reportBody: composed.emailBody,
      whatsappText: whatsappSafe.text,
    };
    useAwazStore.getState().setVoiceSubmissionResult(result);

    if (complaintRecord) {
      useAwazStore.getState().setLatestResult(complaintRecord, finalStatuses, whatsappUrl);
    }

    return {
      ok: emailStatus !== 'failed' && whatsappStatus !== 'failed' && !gmailReconnectNeeded,
      ...(emailStatus ? { email: emailStatus } : {}),
      ...(whatsappStatus ? { whatsapp: whatsappStatus } : {}),
      saved: Boolean(complaintRecord),
      ...(errorMessage ? { error: errorMessage } : {}),
    };
  } finally {
    if (inFlightKey === flightKey) {
      inFlightKey = null;
    }
  }
}

export async function openPendingWhatsappUrl(): Promise<boolean> {
  const store = useAwazStore.getState();
  const result = store.voiceSubmissionResult;
  const url = result?.whatsappUrl || store.lastWhatsappUrl;
  if (!url) return false;

  const win =
    typeof window !== 'undefined' ? window.open(url, '_blank', 'noopener,noreferrer') : null;
  if (!win) {
    return false;
  }

  store.setWhatsappPopupBlocked(false);
  const complaintId = result?.complaint?.id ?? store.latestResultRecord?.id;
  if (complaintId) {
    await store.updateComplaintRecord(complaintId, {
      markWhatsappOpened: true,
      status: 'WhatsApp opened',
    });
  }

  const latestStore = useAwazStore.getState();
  const updatedComplaint = complaintId
    ? latestStore.complaints.find((c) => c.id === complaintId) ?? result?.complaint ?? null
    : result?.complaint ?? null;

  if (result) {
    const nextStatuses: ComplaintStatusLabel[] = result.statuses.includes('WhatsApp opened')
      ? result.statuses
      : [...result.statuses, 'WhatsApp opened'];
    latestStore.setVoiceSubmissionResult({
      ...result,
      whatsappStatus: 'opened',
      statuses: updatedComplaint?.statuses ?? nextStatuses,
      complaint: updatedComplaint,
    });
  }
  return true;
}
