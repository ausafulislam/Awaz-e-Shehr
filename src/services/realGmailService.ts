'use client';

import { getFirebaseConfigErrorMessage, isFirebaseBrowserConfigured } from '@/lib/firebaseClient';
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
    const gmailToken = useAwazStore.getState().gmailAccessToken;
    if (!gmailToken) {
      throw new ApiClientError(
        401,
        'GMAIL_REAUTH_REQUIRED',
        'Gmail permission is not active. Please connect Gmail or save as a local/app draft.'
      );
    }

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
  },

  async sendEmail({ channelId, subject, body, approvalToken, complaintId, complaintPayload }) {
    assertConfigured();
    const gmailToken = useAwazStore.getState().gmailAccessToken;
    if (!gmailToken) {
      throw new ApiClientError(
        401,
        'GMAIL_REAUTH_REQUIRED',
        'Gmail permission expired or missing. Please reconnect Gmail or use WhatsApp.'
      );
    }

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
  },
};
