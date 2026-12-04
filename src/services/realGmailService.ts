'use client';

import { getFirebaseConfigErrorMessage, isFirebaseBrowserConfigured } from '@/lib/firebaseClient';
import { readGmailSession } from '@/lib/gmailSession';
import { useAwazStore } from '@/store/useAwazStore';
import type { ComplaintRecord, ComplaintStatusLabel } from '@/types/awaz';
import { ApiClientError, apiFetch } from './apiClient';
import type { IGmailService } from './interfaces';

function assertConfigured() {
  if (!isFirebaseBrowserConfigured()) {
    throw new ApiClientError(
      503,
      'NOT_CONFIGURED',
      getFirebaseConfigErrorMessage() || 'Firebase is not configured.'
    );
  }
}

async function getActiveGmailToken(missingMessage: string): Promise<string> {
  const state = useAwazStore.getState();
  const stored = state.user ? readGmailSession(state.user.uid) : null;
  const expiredInMemory =
    state.gmailTokenExpiresAt !== null && Date.now() >= state.gmailTokenExpiresAt - 30_000;
  const token = (!expiredInMemory ? state.gmailAccessToken : null) ?? stored?.accessToken ?? null;

  if (!token) {
    await state.disconnectGmail();
    throw new ApiClientError(401, 'GMAIL_REAUTH_REQUIRED', missingMessage);
  }
  return token;
}

export const realGmailService: IGmailService = {
  async issueApproval({ channelId, subject, body }) {
    assertConfigured();
    return await apiFetch<{ approvalToken: string; approvalId: string; expiresAt: string }>(
      '/api/approval',
      {
        method: 'POST',
        body: JSON.stringify({ channelId, subject, body }),
      }
    );
  },

  async createDraft({ channelId, subject, body, complaintId, complaintPayload }) {
    assertConfigured();
    const gmailToken = await getActiveGmailToken(
      'Gmail connection expired. Please reconnect Gmail or save as an app draft.'
    );

    try {
      return await apiFetch<{
        draftId: string;
        status: ComplaintStatusLabel;
        complaint?: ComplaintRecord;
      }>('/api/gmail/send', {
        method: 'POST',
        headers: {
          'X-Gmail-Token': gmailToken,
        },
        body: JSON.stringify({
          channelId,
          subject,
          body,
          mode: 'draft',
          ...(complaintId ? { complaintId } : {}),
          ...(complaintPayload ? { complaintPayload } : {}),
        }),
      });
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'GMAIL_REAUTH_REQUIRED') {
        await useAwazStore.getState().disconnectGmail();
      }
      throw err;
    }
  },

  async sendEmail({ channelId, subject, body, approvalToken, complaintId, complaintPayload }) {
    assertConfigured();
    const gmailToken = await getActiveGmailToken(
      'Gmail connection expired. Please reconnect Gmail or use WhatsApp.'
    );

    try {
      return await apiFetch<{
        messageId: string;
        status: ComplaintStatusLabel;
        complaint?: ComplaintRecord;
      }>('/api/gmail/send', {
        method: 'POST',
        headers: {
          'X-Gmail-Token': gmailToken,
        },
        body: JSON.stringify({
          channelId,
          subject,
          body,
          approvalToken,
          mode: 'send',
          ...(complaintId ? { complaintId } : {}),
          ...(complaintPayload ? { complaintPayload } : {}),
        }),
      });
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'GMAIL_REAUTH_REQUIRED') {
        await useAwazStore.getState().disconnectGmail();
      }
      throw err;
    }
  },
};
