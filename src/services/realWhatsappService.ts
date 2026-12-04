'use client';

import { getFirebaseConfigErrorMessage, isFirebaseBrowserConfigured } from '@/lib/firebaseClient';
import { formatSafeWhatsAppText } from '@/lib/hazard';
import { useAwazStore } from '@/store/useAwazStore';
import type { ComplaintRecord, ComplaintStatusLabel } from '@/types/awaz';
import { ApiClientError, apiFetch } from './apiClient';
import type { IWhatsappService } from './interfaces';

export const realWhatsappService: IWhatsappService = {
  buildClickToChatUrl({ text }) {
    // Only returns cached server URL or generic WhatsApp share URL without exposing raw phone in client bundle
    const cachedUrl = useAwazStore.getState().lastWhatsappUrl;
    if (cachedUrl) return cachedUrl;
    const safe = formatSafeWhatsAppText(text);
    return `https://wa.me/?text=${encodeURIComponent(safe.text)}`;
  },

  async openWhatsApp({
    channelId,
    text,
    approvalToken,
    complaintId,
    complaintPayload,
    deferStatus,
  }) {
    if (!isFirebaseBrowserConfigured()) {
      throw new ApiClientError(
        503,
        'NOT_CONFIGURED',
        getFirebaseConfigErrorMessage() || 'Firebase is not configured.'
      );
    }

    if (!approvalToken) {
      throw new ApiClientError(403, 'INVALID_APPROVAL', 'Human approval token is required.');
    }

    const res = await apiFetch<{
      url: string;
      status: ComplaintStatusLabel;
      deferred?: boolean;
      complaint?: ComplaintRecord;
    }>('/api/whatsapp/link', {
      method: 'POST',
      body: JSON.stringify({
        channelId,
        text,
        approvalToken,
        ...(complaintId ? { complaintId } : {}),
        ...(complaintPayload ? { complaintPayload } : {}),
        ...(deferStatus ? { deferStatus: true } : {}),
      }),
    });
    useAwazStore.getState().setLastWhatsappUrl(res.url);
    return res;
  },
};
