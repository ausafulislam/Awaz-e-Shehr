'use client';

import { isFirebaseBrowserConfigured } from '@/lib/firebaseClient';
import { useAwazStore } from '@/store/useAwazStore';
import type { ComplaintRecord, ComplaintStatusLabel } from '@/types/awaz';
import { ApiClientError, apiFetch } from './apiClient';
import type { IGmailService } from './interfaces';
import { mockGmailService } from './mockGmailService';

export const realGmailService: IGmailService = {
  async issueApproval({ channelId, subject, body }) {
    if (!isFirebaseBrowserConfigured() || useAwazStore.getState().usingMockFallback) {
      return mockGmailService.issueApproval({ channelId, subject, body });
    }
    try {
      return await apiFetch<{ approvalToken: string; approvalId: string; expiresAt: string }>(
        '/api/approval',
        {
          method: 'POST',
          body: JSON.stringify({ channelId, subject, body }),
        }
      );
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'NOT_CONFIGURED') {
        useAwazStore.getState().setUsingMockFallback(true);
        return mockGmailService.issueApproval({ channelId, subject, body });
      }
      throw err;
    }
  },

  async createDraft({ channelId, subject, body, complaintId, complaintPayload }) {
    if (!isFirebaseBrowserConfigured() || useAwazStore.getState().usingMockFallback) {
      return mockGmailService.createDraft({ channelId, subject, body });
    }
    const gmailToken = useAwazStore.getState().gmailAccessToken;
    if (!gmailToken) {
      throw new ApiClientError(
        401,
        'GMAIL_REAUTH_REQUIRED',
        'Gmail permission is not active. Please connect Gmail or save as a local/app draft.'
      );
    }

    try {
      const res = await apiFetch<{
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
      return res;
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'NOT_CONFIGURED') {
        useAwazStore.getState().setUsingMockFallback(true);
        return mockGmailService.createDraft({ channelId, subject, body });
      }
      throw err;
    }
  },

  async sendEmail({ channelId, subject, body, approvalToken, complaintId, complaintPayload }) {
    if (!isFirebaseBrowserConfigured() || useAwazStore.getState().usingMockFallback) {
      return mockGmailService.sendEmail({ channelId, subject, body, approvalToken });
    }
    const gmailToken = useAwazStore.getState().gmailAccessToken;
    if (!gmailToken) {
      throw new ApiClientError(
        401,
        'GMAIL_REAUTH_REQUIRED',
        'Gmail permission expired or missing. Please reconnect Gmail or use WhatsApp.'
      );
    }

    try {
      const res = await apiFetch<{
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
      return res;
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'NOT_CONFIGURED') {
        useAwazStore.getState().setUsingMockFallback(true);
        return mockGmailService.sendEmail({ channelId, subject, body, approvalToken });
      }
      throw err;
    }
  },
};
