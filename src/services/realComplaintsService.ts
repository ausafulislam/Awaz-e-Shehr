'use client';

import { getFirebaseConfigErrorMessage, isFirebaseBrowserConfigured } from '@/lib/firebaseClient';
import type { ComplaintRecord } from '@/types/awaz';
import { ApiClientError, apiFetch } from './apiClient';
import type { IComplaintsService } from './interfaces';

function assertConfigured() {
  if (!isFirebaseBrowserConfigured()) {
    throw new ApiClientError(
      503,
      'NOT_CONFIGURED',
      getFirebaseConfigErrorMessage() || 'Firebase is not configured.'
    );
  }
}

export const realComplaintsService: IComplaintsService = {
  async listComplaints(): Promise<ComplaintRecord[]> {
    assertConfigured();
    try {
      const data = await apiFetch<{ complaints: ComplaintRecord[] }>('/api/complaints', {
        method: 'GET',
      });
      return data.complaints;
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        return [];
      }
      throw err;
    }
  },

  async saveComplaint(
    record: Omit<ComplaintRecord, 'id' | 'createdAt' | 'updatedAt'> & {
      consumerNumber?: string | null;
      saveTranscriptOptIn?: boolean;
      transcript?: {
        sender: 'user' | 'agent' | 'system';
        text: string;
        isUrdu?: boolean;
        timestamp: string;
      }[];
    }
  ): Promise<ComplaintRecord> {
    assertConfigured();
    const payload = {
      category: record.category,
      categoryConfidence: record.categoryConfidence,
      area: record.area,
      startedAt: record.startedAt,
      impact: record.impact,
      consumerNumber: record.consumerNumber ?? null,
      consumerRefMasked: record.consumerRefMasked ?? null,
      hazardFlag: record.hazardFlag,
      summary: record.summary,
      reportText: record.reportText,
      emailSubject: record.emailSubject,
      channelChoice: record.channelChoice,
      channelIds: record.channelIds,
      status: record.status,
      statuses: record.statuses,
      gmailMessageId: record.gmailMessageId ?? null,
      userReference: record.userReference ?? null,
      ...(record.saveTranscriptOptIn && record.transcript
        ? {
            saveTranscriptOptIn: true,
            transcript: record.transcript,
          }
        : {}),
    };
    const data = await apiFetch<{ complaint: ComplaintRecord }>('/api/complaints', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return data.complaint;
  },

  async updateComplaint(id, patch): Promise<ComplaintRecord | null> {
    assertConfigured();
    const body: Record<string, unknown> = {};
    if (patch.userReference !== undefined) {
      body.userReference = patch.userReference;
    }
    if (patch.markWhatsappOpened || patch.status === 'WhatsApp opened') {
      body.markWhatsappOpened = true;
    }
    if (patch.markUserSent || patch.status === 'User says sent') {
      body.markUserSent = true;
    }
    const data = await apiFetch<{ complaint: ComplaintRecord }>(
      `/api/complaints/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(body),
      }
    );
    return data.complaint;
  },

  async deleteComplaint(id: string): Promise<void> {
    assertConfigured();
    await apiFetch(`/api/complaints/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  async deleteAllForUser(): Promise<void> {
    assertConfigured();
    await apiFetch('/api/me', {
      method: 'DELETE',
    });
  },
};
