'use client';

import { isFirebaseBrowserConfigured } from '@/lib/firebaseClient';
import { useAwazStore } from '@/store/useAwazStore';
import type { ComplaintRecord, ComplaintStatusLabel } from '@/types/awaz';
import { ApiClientError, apiFetch } from './apiClient';
import type { IWhatsappService } from './interfaces';
import { mockWhatsappService } from './mockWhatsappService';

export const realWhatsappService: IWhatsappService = {
  buildClickToChatUrl({ channelId, text }) {
    // Only returns cached server URL or safe fallback without exposing raw phone in client bundle
    const cachedUrl = useAwazStore.getState().lastWhatsappUrl;
    if (cachedUrl) return cachedUrl;
    return mockWhatsappService.buildClickToChatUrl({ channelId, text });
  },

  async openWhatsApp({ channelId, text, approvalToken, complaintId, complaintPayload }) {
    if (!isFirebaseBrowserConfigured() || useAwazStore.getState().usingMockFallback) {
      const res = await mockWhatsappService.openWhatsApp({ channelId, text });
      useAwazStore.getState().setLastWhatsappUrl(res.url);
      return res;
    }

    if (!approvalToken) {
      throw new ApiClientError(403, 'INVALID_APPROVAL', 'Human approval token is required.');
    }

    try {
      const res = await apiFetch<{
        url: string;
        status: ComplaintStatusLabel;
        complaint?: ComplaintRecord;
      }>('/api/whatsapp/link', {
        method: 'POST',
        body: JSON.stringify({
          channelId,
          text,
          approvalToken,
          ...(complaintId ? { complaintId } : {}),
          ...(complaintPayload ? { complaintPayload } : {}),
        }),
      });
      useAwazStore.getState().setLastWhatsappUrl(res.url);
      return res;
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'NOT_CONFIGURED') {
        useAwazStore.getState().setUsingMockFallback(true);
        const res = await mockWhatsappService.openWhatsApp({ channelId, text });
        useAwazStore.getState().setLastWhatsappUrl(res.url);
        return res;
      }
      throw err;
    }
  },
};
