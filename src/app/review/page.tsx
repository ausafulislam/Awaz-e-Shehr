'use client';

import React, { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Bolt,
  Check,
  Copy,
  Edit3,
  Lock,
  Mail,
  MessageCircle,
  PhoneCall,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { getDictionary } from '@/i18n';
import { useAwazStore } from '@/store/useAwazStore';
import {
  agentService,
  directoryService,
  gmailService,
  whatsappService,
} from '@/services';
import { ApiClientError } from '@/services/apiClient';
import { AuthFlowError } from '@/services/realAuthService';
import { isFirebaseBrowserConfigured } from '@/lib/firebaseClient';
import { notifyActiveLiveSessionOutcome } from '@/lib/live/activeSessionRef';
import { ModalShell } from '@/components/ui/ModalShell';
import { formatSafeWhatsAppText, maskConsumerNumber } from '@/lib/hazard';
import type {
  ChannelChoice,
  ComplaintCategory,
  ComplaintRecord,
  ComplaintStatusLabel,
  ImpactLevel,
} from '@/types/awaz';

const CATEGORIES: ComplaintCategory[] = [
  'power_outage',
  'voltage_problem',
  'transformer_feeder',
  'broken_wire',
  'meter_complaint',
  'billing_complaint',
  'connection_inquiry',
];

const IMPACTS: ImpactLevel[] = ['single_home', 'multiple_homes', 'whole_street', 'unknown'];

export default function ReviewApprovePage() {
  const router = useRouter();

  const language = useAwazStore((s) => s.language);
  const user = useAwazStore((s) => s.user);
  const authInitialized = useAwazStore((s) => s.authInitialized);
  const gmailAccessToken = useAwazStore((s) => s.gmailAccessToken);
  const useMocks = useAwazStore((s) => s.useMocks);
  const firebaseConfigError = useAwazStore((s) => s.firebaseConfigError);
  const connectGmail = useAwazStore((s) => s.connectGmail);
  const disconnectGmail = useAwazStore((s) => s.disconnectGmail);
  const fields = useAwazStore((s) => s.fields);
  const updateFields = useAwazStore((s) => s.updateFields);
  const transcript = useAwazStore((s) => s.transcript);
  const saveTranscriptOptIn = useAwazStore((s) => s.saveTranscriptOptIn);
  const channelChoice = useAwazStore((s) => s.channelChoice);
  const setChannelChoice = useAwazStore((s) => s.setChannelChoice);
  const saveNewComplaint = useAwazStore((s) => s.saveNewComplaint);
  const upsertComplaintResult = useAwazStore((s) => s.upsertComplaintResult);
  const setLastWhatsappUrl = useAwazStore((s) => s.setLastWhatsappUrl);
  const setWhatsappPopupBlocked = useAwazStore((s) => s.setWhatsappPopupBlocked);
  const setHazardOverlayOpen = useAwazStore((s) => s.setHazardOverlayOpen);
  const addToast = useAwazStore((s) => s.addToast);

  const t = getDictionary(language);
  const firebaseConfigured = isFirebaseBrowserConfigured();
  const guestBlocked = !useMocks && firebaseConfigured && authInitialized && !user;

  const effectiveCategory: ComplaintCategory = fields.category ?? 'power_outage';
  const confidencePct = Math.round((fields.categoryConfidence ?? 0.94) * 100);

  const composed = useMemo(
    () =>
      agentService.composeReport(
        {
          ...fields,
          category: effectiveCategory,
        },
        language
      ),
    [fields, effectiveCategory, language]
  );

  const [editingFields, setEditingFields] = useState(false);
  const [previewTab, setPreviewTab] = useState<'email' | 'whatsapp'>(
    channelChoice === 'whatsapp' ? 'whatsapp' : 'email'
  );
  const [editedSubject, setEditedSubject] = useState<string | null>(null);
  const [editedBody, setEditedBody] = useState<string | null>(null);
  const [editedWhatsapp, setEditedWhatsapp] = useState<string | null>(null);
  const [summaryConfirmed, setSummaryConfirmed] = useState(false);
  const [confirmModalOpen, setConfirmModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [gmailConnecting, setGmailConnecting] = useState(false);
  const [actionError, setActionError] = useState<{
    message: string;
    showGmailConnect?: boolean;
    showRedirectConnect?: boolean;
  } | null>(null);

  const submittingRef = useRef(false);

  const emailSubject = editedSubject ?? composed.emailSubject;
  const emailBody = editedBody ?? composed.emailBody;
  const whatsappText = editedWhatsapp ?? composed.whatsappText;
  const whatsappSafe = useMemo(() => formatSafeWhatsAppText(whatsappText), [whatsappText]);
  const isEmptyDraft =
    authInitialized &&
    !guestBlocked &&
    !fields.category &&
    !fields.area &&
    !fields.startedAt &&
    !fields.summary &&
    transcript.length === 0;

  const emailLabel = directoryService.getChannelLabel('ke_email', language);
  const whatsappLabel = directoryService.getChannelLabel('ke_whatsapp', language);

  const destinationSummary =
    channelChoice === 'email'
      ? emailLabel
      : channelChoice === 'whatsapp'
      ? whatsappLabel
      : `${emailLabel} & ${whatsappLabel}`;

  const needsEmail = channelChoice === 'email' || channelChoice === 'both';
  const needsLiveGmailAuth =
    needsEmail && !useMocks && (!user?.gmailConnected || !gmailAccessToken);

  const buildServerPayload = (overrideChoice?: ChannelChoice) => {
    const choice = overrideChoice ?? channelChoice;
    return {
      category: effectiveCategory,
      categoryConfidence: fields.categoryConfidence ?? 0.94,
      area: fields.area || t.voice.notProvided,
      startedAt: fields.startedAt || t.voice.notProvided,
      impact: fields.impact ?? 'unknown',
      consumerNumber: fields.consumerNumber ?? null,
      consumerRefMasked: maskConsumerNumber(fields.consumerNumber),
      hazardFlag: fields.hazardDetected,
      summary:
        fields.summary ||
        `${t.voice.categories[effectiveCategory]} — ${fields.area || t.voice.notProvided}`,
      reportText: choice === 'whatsapp' ? whatsappText : emailBody,
      emailSubject,
      channelChoice: choice,
      channelIds:
        choice === 'email'
          ? (['ke_email'] as ('ke_email' | 'ke_whatsapp')[])
          : choice === 'whatsapp'
          ? (['ke_whatsapp'] as ('ke_email' | 'ke_whatsapp')[])
          : (['ke_email', 'ke_whatsapp'] as ('ke_email' | 'ke_whatsapp')[]),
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
  };

  const handleConnectGmail = async (useRedirect = false) => {
    setGmailConnecting(true);
    setActionError(null);
    try {
      const ok = await connectGmail({ useRedirect });
      if (ok) {
        addToast({ type: 'success', title: 'Gmail compose permission connected' });
      }
    } catch (err) {
      if (err instanceof AuthFlowError) {
        setActionError({
          message: err.message,
          showGmailConnect: true,
          showRedirectConnect: err.code === 'POPUP_BLOCKED',
        });
      } else {
        setActionError({
          message: 'Could not connect Gmail permission. You can retry or switch to WhatsApp.',
          showGmailConnect: true,
        });
      }
    } finally {
      setGmailConnecting(false);
    }
  };

  const validateBeforeSubmit = (): boolean => {
    if (fields.hazardDetected) {
      setActionError({ message: t.review.hazardBlocked });
      return false;
    }
    if (!fields.area?.trim()) {
      setEditingFields(true);
      setActionError({ message: t.review.validationArea });
      return false;
    }
    if (needsEmail && (!emailSubject.trim() || !emailBody.trim())) {
      setActionError({ message: t.review.validationEmail });
      return false;
    }
    if ((channelChoice === 'whatsapp' || channelChoice === 'both') && !whatsappSafe.text.trim()) {
      setActionError({ message: t.review.validationWhatsapp });
      return false;
    }
    return true;
  };

  const handleCopyFallbackReport = async () => {
    const textToCopy =
      channelChoice === 'whatsapp' ? whatsappSafe.text : `${emailSubject}\n\n${emailBody}`;
    try {
      await navigator.clipboard.writeText(textToCopy);
      addToast({ type: 'success', title: t.result.copied });
    } catch {
      addToast({ type: 'error', title: t.system.unavailableTitle });
    }
  };

  const handleSaveDraftOnly = async () => {
    if (guestBlocked) {
      router.push('/signin?next=review');
      return;
    }
    if (submittingRef.current) return;
    setActionError(null);
    if (!validateBeforeSubmit()) return;

    submittingRef.current = true;
    setSubmitting(true);
    try {
      const payload = buildServerPayload();

      if (!useMocks && firebaseConfigError) {
        setActionError({ message: firebaseConfigError });
        return;
      }

      if (needsEmail && !useMocks && (!user?.gmailConnected || !gmailAccessToken)) {
        // Request incremental Gmail scope first when saving draft into Gmail
        try {
          const ok = await connectGmail();
          if (!ok) {
            setActionError({
              message:
                'Gmail permission is needed to save a draft in your Gmail. Connect Gmail or switch to WhatsApp / app draft.',
              showGmailConnect: true,
            });
            return;
          }
        } catch (err) {
          if (err instanceof AuthFlowError) {
            if (err.code === 'REDIRECTING') return;
            setActionError({
              message: err.message,
              showGmailConnect: true,
              showRedirectConnect: err.code === 'POPUP_BLOCKED',
            });
          }
          return;
        }
      }

      if (needsEmail && (useMocks || user?.gmailConnected || useAwazStore.getState().gmailAccessToken)) {
        const draftRes = await gmailService.createDraft({
          channelId: 'ke_email',
          subject: emailSubject,
          body: emailBody,
          complaintPayload: payload,
        });

        if (draftRes.complaint) {
          upsertComplaintResult(draftRes.complaint);
        } else {
          await saveNewComplaint({
            ...payload,
            status: draftRes.status,
            statuses: ['Draft created', draftRes.status],
          });
        }
        addToast({ type: 'success', title: draftRes.status });
        router.push('/result');
        return;
      }

      await saveNewComplaint({
        ...payload,
        status: 'Draft created',
        statuses: ['Draft created'],
      });
      addToast({ type: 'success', title: 'Draft created' });
      router.push('/result');
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'GMAIL_REAUTH_REQUIRED') {
        await disconnectGmail();
        setActionError({
          message: err.message,
          showGmailConnect: true,
        });
      } else {
        setActionError({
          message:
            err instanceof Error
              ? err.message
              : 'Could not save draft right now. Please try again.',
        });
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const handleApprovedSend = async () => {
    if (guestBlocked) {
      router.push('/signin?next=review');
      return;
    }
    if (submittingRef.current) return;
    setActionError(null);
    if (!validateBeforeSubmit()) {
      setConfirmModalOpen(false);
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    try {
      const payload = buildServerPayload();

      if (!useMocks && firebaseConfigError) {
        setConfirmModalOpen(false);
        setActionError({ message: firebaseConfigError });
        return;
      }

      // Step 1: Ensure incremental Gmail scope is granted if Email is selected
      if (needsEmail && !useMocks && !useAwazStore.getState().gmailAccessToken) {
        try {
          const ok = await connectGmail();
          if (!ok) {
            setConfirmModalOpen(false);
            setActionError({
              message:
                'Gmail compose permission is required to send from your Gmail. You can retry or switch to WhatsApp.',
              showGmailConnect: true,
            });
            return;
          }
        } catch (err) {
          setConfirmModalOpen(false);
          if (err instanceof AuthFlowError) {
            if (err.code === 'REDIRECTING') return;
            setActionError({
              message: err.message,
              showGmailConnect: true,
              showRedirectConnect: err.code === 'POPUP_BLOCKED',
            });
          } else {
            setActionError({
              message: 'Could not obtain Gmail permission. You can retry or switch to WhatsApp.',
              showGmailConnect: true,
            });
          }
          return;
        }
      }

      const statuses: ComplaintStatusLabel[] = ['Draft created'];
      let gmailMessageId: string | undefined;
      let serverComplaint: ComplaintRecord | undefined;
      let generatedWaUrl: string | undefined;

      // Step 2: Issue server approval + send Gmail if Email or Both
      if (channelChoice === 'email' || channelChoice === 'both') {
        const emailApproval = await gmailService.issueApproval({
          channelId: 'ke_email',
          subject: emailSubject,
          body: emailBody,
        });

        const emailRes = await gmailService.sendEmail({
          channelId: 'ke_email',
          subject: emailSubject,
          body: emailBody,
          approvalToken: emailApproval.approvalToken,
          complaintPayload: payload,
        });
        gmailMessageId = emailRes.messageId;
        statuses.push(emailRes.status);
        if (emailRes.complaint) {
          serverComplaint = emailRes.complaint;
          upsertComplaintResult(emailRes.complaint);
        }
        notifyActiveLiveSessionOutcome('Email sent from your Gmail');
      }

      // Step 3: Issue server approval + get WhatsApp link if WhatsApp or Both
      if (channelChoice === 'whatsapp' || channelChoice === 'both') {
        const waApproval = await gmailService.issueApproval({
          channelId: 'ke_whatsapp',
          subject: '',
          body: whatsappSafe.text,
        });

        const waRes = await whatsappService.openWhatsApp({
          channelId: 'ke_whatsapp',
          text: whatsappSafe.text,
          approvalToken: waApproval.approvalToken,
          complaintId: serverComplaint?.id,
          complaintPayload: serverComplaint ? undefined : payload,
        });
        generatedWaUrl = waRes.url;
        setLastWhatsappUrl(waRes.url);
        statuses.push(waRes.status);

        if (waRes.complaint) {
          serverComplaint = waRes.complaint;
          upsertComplaintResult(waRes.complaint, waRes.url);
        }

        if (typeof window !== 'undefined') {
          const popup = window.open(waRes.url, '_blank', 'noopener,noreferrer');
          setWhatsappPopupBlocked(!popup);
        }
        notifyActiveLiveSessionOutcome('WhatsApp opened');
      }

      // In mock mode only, persist locally in mockComplaintsService if no server complaint returned
      if (!serverComplaint && useMocks) {
        const finalStatus = statuses[statuses.length - 1];
        await saveNewComplaint({
          ...payload,
          status: finalStatus,
          statuses,
          gmailMessageId,
        });
        if (generatedWaUrl) {
          setLastWhatsappUrl(generatedWaUrl);
        }
      }

      setConfirmModalOpen(false);
      router.push('/result');
    } catch (err) {
      setConfirmModalOpen(false);
      if (err instanceof ApiClientError && err.code === 'GMAIL_REAUTH_REQUIRED') {
        await disconnectGmail();
        setActionError({
          message: err.message,
          showGmailConnect: true,
        });
      } else {
        const message =
          err instanceof Error
            ? err.message
            : 'Could not complete sending. You can retry, use WhatsApp, or copy the report.';
        setActionError({ message });
        addToast({
          type: 'error',
          title: 'Send failed',
          description: message,
        });
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  if (guestBlocked) {
    return (
      <main className="w-[92%] max-w-md mx-auto py-14">
        <div className="rounded-[28px] bg-surface border border-white/[0.08] p-6 sm:p-8 flex flex-col items-center text-center gap-5">
          <div className="w-14 h-14 rounded-full bg-primary/15 border border-primary/35 text-primary flex items-center justify-center">
            <Lock className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-heading text-2xl font-light text-white">{t.signin.title}</h1>
            <p className="text-sm text-secondary-text mt-2">{t.signin.subtitle}</p>
          </div>
          <Link
            href="/signin?next=review"
            className="min-h-[48px] w-full px-6 py-3 rounded-full bg-primary text-on-primary text-sm font-semibold inline-flex items-center justify-center"
          >
            {t.nav.signIn}
          </Link>
        </div>
      </main>
    );
  }

  if (isEmptyDraft) {
    return (
      <main className="w-[92%] max-w-md mx-auto py-14">
        <div className="rounded-[28px] bg-surface border border-white/[0.08] p-6 sm:p-8 flex flex-col items-center text-center gap-5">
          <div className="w-14 h-14 rounded-full bg-lavender/15 border border-lavender/35 text-lavender flex items-center justify-center">
            <AlertCircle className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-heading text-2xl font-light text-white">{t.review.emptyTitle}</h1>
            <p className="text-sm text-secondary-text mt-2 leading-relaxed">{t.review.emptyDesc}</p>
          </div>
          <div className="w-full flex flex-col gap-3">
            <Link
              href="/voice"
              className="min-h-[48px] w-full px-6 py-3 rounded-full bg-primary text-on-primary text-sm font-semibold inline-flex items-center justify-center"
            >
              {t.landing.startVoice}
            </Link>
            <Link
              href="/"
              className="min-h-[48px] w-full px-6 py-3 rounded-full bg-surface-2 hover:bg-white/10 border border-white/10 text-sm font-medium text-white inline-flex items-center justify-center"
            >
              {t.safety.backHome}
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="w-[92%] max-w-5xl mx-auto py-6 sm:py-10 flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => router.push('/voice')}
          className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-full bg-surface hover:bg-surface-2 border border-white/[0.08] text-sm font-medium text-white cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{t.voice.back}</span>
        </button>

        <span className="px-3.5 py-1.5 rounded-full bg-lavender/15 border border-lavender/35 text-lavender text-xs font-medium">
          Draft created • Pending your approval
        </span>
      </div>

      <div className="flex flex-col gap-2">
        <h1 className="font-heading text-3xl sm:text-4xl font-light text-white">
          {t.review.title}
        </h1>
        <p className="text-sm sm:text-base text-secondary-text">{t.review.subtitle}</p>
      </div>

      {/* Electrical Hazard Blocked Banner */}
      {fields.hazardDetected && (
        <div
          role="alert"
          className="rounded-[24px] bg-emergency/15 border border-emergency p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-emergency shrink-0 mt-0.5" />
            <p className="text-sm font-medium text-white leading-relaxed">
              {t.review.hazardBlocked}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <a
              href="tel:118"
              className="min-h-[44px] px-4 py-2 rounded-full bg-emergency text-on-emergency text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <PhoneCall className="w-3.5 h-3.5" />
              <span>{t.safety.call118}</span>
            </a>
            <button
              type="button"
              onClick={() => setHazardOverlayOpen(true)}
              className="min-h-[44px] px-4 py-2 rounded-full bg-surface-2 border border-white/15 text-white text-xs font-medium cursor-pointer"
            >
              {t.safety.badge}
            </button>
          </div>
        </div>
      )}

      {/* Inline Error Alert (e.g., Gmail scope declined/expired or API failure) */}
      {actionError && (
        <div
          role="alert"
          className="rounded-[24px] bg-emergency/10 border border-emergency/45 p-5 flex flex-col gap-3"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-emergency shrink-0 mt-0.5" />
            <p className="text-sm text-white leading-relaxed">{actionError.message}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {actionError.showGmailConnect && (
              <button
                type="button"
                disabled={gmailConnecting}
                onClick={() => handleConnectGmail(false)}
                className="min-h-[44px] px-4 py-2 rounded-full bg-primary text-on-primary text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {gmailConnecting ? t.orbStates.connecting : 'Connect Gmail'}
              </button>
            )}
            {actionError.showRedirectConnect && (
              <button
                type="button"
                disabled={gmailConnecting}
                onClick={() => handleConnectGmail(true)}
                className="min-h-[44px] px-4 py-2 rounded-full bg-surface-2 border border-white/15 text-white text-xs font-medium cursor-pointer"
              >
                Continue via Redirect
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setChannelChoice('whatsapp');
                setPreviewTab('whatsapp');
                setActionError(null);
              }}
              className="min-h-[44px] px-4 py-2 rounded-full bg-surface-2 border border-white/15 text-white text-xs font-medium cursor-pointer"
            >
              Switch to WhatsApp
            </button>
            <button
              type="button"
              onClick={handleCopyFallbackReport}
              className="min-h-[44px] px-4 py-2 rounded-full bg-surface-2 border border-white/15 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5 text-lavender" />
              <span>{t.result.copyReport}</span>
            </button>
          </div>
        </div>
      )}

      {/* Summary & Editable Fields Card */}
      <section className="rounded-[24px] bg-surface border border-white/[0.08] divide-y divide-white/[0.08]">
        <div className="p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <span className="w-11 h-11 rounded-full bg-primary text-on-primary flex items-center justify-center shrink-0">
              <Bolt className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <span className="text-xs text-secondary-text block">
                {t.review.summaryCardTitle}
              </span>
              <div className="flex flex-wrap items-center gap-2 mt-1">
                <span className="font-heading text-lg font-semibold text-white">
                  {t.voice.categories[effectiveCategory]}
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-primary/15 text-primary text-xs font-medium">
                  {confidencePct}% {t.review.confidenceLabel}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setEditingFields((v) => !v)}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-surface-2 hover:bg-white/10 border border-white/10 text-xs font-medium text-white cursor-pointer"
          >
            {editingFields ? (
              <Check className="w-3.5 h-3.5 text-primary" />
            ) : (
              <Edit3 className="w-3.5 h-3.5 text-lavender" />
            )}
            <span>{editingFields ? t.voice.save : t.review.editFields}</span>
          </button>
        </div>

        {!editingFields ? (
          <div className="p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="min-w-0">
              <span className="text-xs text-secondary-text block">{t.voice.fields.area}</span>
              <span className="text-sm font-medium text-white mt-1 block break-words">
                {fields.area || t.voice.notProvided}
              </span>
            </div>
            <div className="min-w-0">
              <span className="text-xs text-secondary-text block">{t.voice.fields.started}</span>
              <span className="text-sm font-medium text-white mt-1 block break-words">
                {fields.startedAt || t.voice.notProvided}
              </span>
            </div>
            <div className="min-w-0">
              <span className="text-xs text-secondary-text block">{t.voice.fields.impact}</span>
              <span className="text-sm font-medium text-white mt-1 block">
                {fields.impact ? t.voice.impacts[fields.impact] : t.voice.notProvided}
              </span>
            </div>
            <div className="min-w-0">
              <span className="text-xs text-secondary-text block">
                {t.voice.fields.consumerNumber}
              </span>
              <span className="text-sm font-medium text-white mt-1 block">
                {fields.consumerNumber
                  ? maskConsumerNumber(fields.consumerNumber)
                  : t.voice.notProvided}
              </span>
            </div>
          </div>
        ) : (
          <div className="p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="flex flex-col gap-1.5 text-xs text-secondary-text">
              <span>{t.voice.fields.category}</span>
              <select
                value={effectiveCategory}
                onChange={(e) => {
                  updateFields({
                    category: e.target.value as ComplaintCategory,
                    categoryConfidence: 1,
                  });
                  setSummaryConfirmed(false);
                }}
                className="min-h-[44px] bg-surface-2 border border-white/15 rounded-xl px-3 py-2.5 text-sm text-white"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {t.voice.categories[c]}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1.5 text-xs text-secondary-text">
              <span>{t.voice.fields.area}</span>
              <input
                type="text"
                value={fields.area || ''}
                onChange={(e) => {
                  updateFields({ area: e.target.value || null });
                  setSummaryConfirmed(false);
                  setActionError(null);
                }}
                placeholder="e.g. Gulshan-e-Iqbal, Block 13-D"
                className="min-h-[44px] bg-surface-2 border border-white/15 rounded-xl px-3 py-2.5 text-sm text-white"
              />
            </label>

            <label className="flex flex-col gap-1.5 text-xs text-secondary-text">
              <span>{t.voice.fields.started}</span>
              <input
                type="text"
                value={fields.startedAt || ''}
                onChange={(e) => {
                  updateFields({ startedAt: e.target.value || null });
                  setSummaryConfirmed(false);
                }}
                placeholder="e.g. Last night, 11:30 PM"
                className="min-h-[44px] bg-surface-2 border border-white/15 rounded-xl px-3 py-2.5 text-sm text-white"
              />
            </label>

            <label className="flex flex-col gap-1.5 text-xs text-secondary-text">
              <span>{t.voice.fields.impact}</span>
              <select
                value={fields.impact || 'unknown'}
                onChange={(e) => {
                  updateFields({ impact: e.target.value as ImpactLevel });
                  setSummaryConfirmed(false);
                }}
                className="min-h-[44px] bg-surface-2 border border-white/15 rounded-xl px-3 py-2.5 text-sm text-white"
              >
                {IMPACTS.map((imp) => (
                  <option key={imp} value={imp}>
                    {t.voice.impacts[imp]}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1.5 text-xs text-secondary-text sm:col-span-2">
              <span>{t.voice.fields.consumerNumber}</span>
              <input
                type="text"
                value={fields.consumerNumber || ''}
                onChange={(e) => {
                  updateFields({ consumerNumber: e.target.value || null });
                  setSummaryConfirmed(false);
                }}
                placeholder="Optional (e.g. LA-8834912)"
                className="min-h-[44px] bg-surface-2 border border-white/15 rounded-xl px-3 py-2.5 text-sm text-white"
              />
            </label>
          </div>
        )}
      </section>

      {/* Channel Segmented Control */}
      <section className="rounded-[24px] bg-surface border border-white/[0.08] p-5 sm:p-6 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-heading text-lg font-semibold text-white">
              {t.review.channelTitle}
            </h2>
            <p className="text-xs text-secondary-text mt-0.5">
              {t.review.recipientLabel}:{' '}
              <span className="text-white font-medium">{destinationSummary}</span>
            </p>
          </div>

          {/* Segmented Control */}
          <div
            role="group"
            aria-label={t.review.channelTitle}
            className="inline-flex flex-wrap bg-surface-2 border border-white/[0.08] rounded-full p-1"
          >
            {(['email', 'whatsapp', 'both'] as ChannelChoice[]).map((choice) => {
              const active = channelChoice === choice;
              return (
                <button
                  key={choice}
                  type="button"
                  onClick={() => {
                    setChannelChoice(choice);
                    setPreviewTab(choice === 'whatsapp' ? 'whatsapp' : 'email');
                    setActionError(null);
                  }}
                  className={`min-h-[44px] px-4 py-1.5 rounded-full text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-primary text-on-primary'
                      : 'text-secondary-text hover:text-white'
                  }`}
                >
                  {t.review.channels[choice]}
                </button>
              );
            })}
          </div>
        </div>

        {/* Incremental Gmail Scope Notice when Email is selected and token not yet granted */}
        {needsLiveGmailAuth && (
          <div className="rounded-2xl bg-surface-2 border border-lavender/35 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-xs sm:text-sm font-medium text-white">
                Gmail permission required only when you choose Email
              </p>
              <p className="text-xs text-secondary-text mt-0.5">
                {t.signin.plainExplanation}
              </p>
            </div>
            <button
              type="button"
              disabled={gmailConnecting}
              onClick={() => handleConnectGmail(false)}
              className="min-h-[44px] px-4 py-2 rounded-full bg-lavender text-on-lavender text-xs font-semibold cursor-pointer disabled:opacity-60 shrink-0"
            >
              {gmailConnecting ? t.orbStates.connecting : 'Grant Gmail Compose Access'}
            </button>
          </div>
        )}

        {/* Message Preview Tabs */}
        <div className="flex flex-wrap items-center gap-2 border-b border-white/[0.08] pb-3">
          <button
            type="button"
            onClick={() => setPreviewTab('email')}
            className={`min-h-[44px] inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
              previewTab === 'email'
                ? 'bg-lavender text-on-lavender'
                : 'bg-surface-2 text-secondary-text hover:text-white'
            }`}
          >
            <Mail className="w-3.5 h-3.5" />
            <span>{t.review.previewTabs.email}</span>
          </button>
          <button
            type="button"
            onClick={() => setPreviewTab('whatsapp')}
            className={`min-h-[44px] inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
              previewTab === 'whatsapp'
                ? 'bg-primary text-on-primary'
                : 'bg-surface-2 text-secondary-text hover:text-white'
            }`}
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>{t.review.previewTabs.whatsapp}</span>
          </button>
        </div>

        {previewTab === 'email' ? (
          <div className="flex flex-col gap-3">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs text-secondary-text">{t.review.subjectLabel}</span>
              <input
                type="text"
                value={emailSubject}
                onChange={(e) => {
                  setEditedSubject(e.target.value);
                  setSummaryConfirmed(false);
                  setActionError(null);
                }}
                className="min-h-[44px] w-full rounded-xl bg-surface-2 border border-white/10 px-4 py-2.5 text-sm text-white focus:outline-2 focus:outline-primary"
              />
            </label>
            <textarea
              rows={8}
              value={emailBody}
              onChange={(e) => {
                setEditedBody(e.target.value);
                setSummaryConfirmed(false);
                setActionError(null);
              }}
              aria-label={t.review.previewTabs.email}
              className="w-full rounded-2xl bg-surface-2 border border-white/10 p-4 text-sm text-white leading-relaxed focus:outline-2 focus:outline-primary"
            />
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <textarea
              rows={7}
              value={whatsappText}
              onChange={(e) => {
                setEditedWhatsapp(e.target.value);
                setSummaryConfirmed(false);
                setActionError(null);
              }}
              aria-label={t.review.previewTabs.whatsapp}
              className="w-full rounded-2xl bg-surface-2 border border-white/10 p-4 text-sm text-white leading-relaxed focus:outline-2 focus:outline-primary"
            />
            {whatsappSafe.truncated && (
              <p className="text-xs text-lavender px-1" role="status">
                {t.review.whatsappTruncated}
              </p>
            )}
          </div>
        )}
      </section>

      {/* Human Approval Gate */}
      <section className="rounded-[24px] bg-surface border border-white/[0.08] p-5 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5">
        <label className="flex items-center gap-3 cursor-pointer select-none min-h-[48px]">
          <input
            type="checkbox"
            checked={summaryConfirmed}
            disabled={fields.hazardDetected}
            onChange={(e) => setSummaryConfirmed(e.target.checked)}
            className="w-5 h-5 rounded accent-[#C7FF32] cursor-pointer shrink-0 disabled:opacity-40"
          />
          <span className="text-sm sm:text-base font-medium text-white">
            {t.review.confirmCheckbox}
          </span>
        </label>

        <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
          <button
            type="button"
            disabled={submitting || fields.hazardDetected}
            onClick={handleSaveDraftOnly}
            className="min-h-[48px] flex-1 sm:flex-initial px-5 py-3 rounded-full bg-surface-2 hover:bg-white/10 border border-white/10 text-sm font-medium text-white cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {submitting ? t.orbStates.connecting : t.review.saveDraftBtn}
          </button>

          <motion.button
            type="button"
            whileTap={summaryConfirmed && !fields.hazardDetected ? { scale: 0.97 } : undefined}
            disabled={!summaryConfirmed || submitting || fields.hazardDetected}
            onClick={() => {
              setActionError(null);
              if (validateBeforeSubmit()) {
                setConfirmModalOpen(true);
              }
            }}
            className="min-h-[48px] flex-1 sm:flex-initial px-7 py-3 rounded-full bg-primary hover:bg-primary-bright text-on-primary text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all hover:shadow-[0_0_26px_rgba(199,255,50,0.4)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>{t.review.approveBtn}</span>
          </motion.button>
        </div>
      </section>

      {/* Approval Confirmation Popup */}
      <ModalShell
        open={confirmModalOpen}
        onClose={() => !submitting && setConfirmModalOpen(false)}
        ariaLabel={t.review.approvalModalTitle}
        maxWidthClass="max-w-xl"
      >
        <div className="flex flex-col gap-5">
          <div>
            <h2 className="font-heading text-xl font-semibold text-white">
              {t.review.approvalModalTitle}
            </h2>
            <p className="text-sm text-secondary-text mt-1.5">
              {channelChoice === 'email'
                ? `${t.review.approvalModalEmailDesc} `
                : channelChoice === 'whatsapp'
                ? `${t.review.approvalModalWhatsAppDesc} `
                : `${t.review.approvalModalBothDesc} `}
              <strong className="text-primary">{destinationSummary}</strong>
            </p>
          </div>

          <div className="rounded-2xl bg-surface-2 border border-white/[0.08] p-4 max-h-60 overflow-y-auto">
            {channelChoice !== 'whatsapp' && (
              <p className="text-xs font-semibold text-lavender mb-2">
                {t.review.subjectLabel}: {emailSubject}
              </p>
            )}
            <pre className="whitespace-pre-wrap font-sans text-xs sm:text-sm text-white/90 leading-relaxed">
              {channelChoice === 'whatsapp' ? whatsappSafe.text : emailBody}
            </pre>
          </div>

          <div className="flex flex-col-reverse sm:flex-row justify-end gap-3">
            <button
              type="button"
              disabled={submitting}
              onClick={() => setConfirmModalOpen(false)}
              className="min-h-[48px] px-6 py-3 rounded-full bg-surface-2 hover:bg-white/10 border border-white/10 text-sm font-medium text-white cursor-pointer disabled:opacity-50"
            >
              {t.review.cancel}
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={handleApprovedSend}
              className="min-h-[48px] px-7 py-3 rounded-full bg-primary hover:bg-primary-bright text-on-primary text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all hover:shadow-[0_0_24px_rgba(199,255,50,0.4)] disabled:opacity-60 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>{submitting ? t.orbStates.connecting : t.review.confirmSend}</span>
            </button>
          </div>
        </div>
      </ModalShell>
    </main>
  );
}
