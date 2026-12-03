'use client';

import { isFirebaseBrowserConfigured } from '@/lib/firebaseClient';
import type { ComplaintRecord } from '@/types/awaz';
import { ApiClientError, apiFetch } from './apiClient';
import type { IComplaintsService } from './interfaces';
import { mockComplaintsService } from './mockComplaintsService';

function shouldUseMock(): boolean {
  return !isFirebaseBrowserConfigured();
}

export const realComplaintsService: IComplaintsService = {
  async listComplaints(uid: string): Promise<ComplaintRecord[]> {
    if (shouldUseMock()) {
      return mockComplaintsService.listComplaints(uid);
    }
    try {
      const data = await apiFetch<{ complaints: ComplaintRecord[] }>('/api/complaints', {
        method: 'GET',
      });
      return data.complaints;
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'NOT_CONFIGURED') {
        return mockComplaintsService.listComplaints(uid);
      }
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
    if (shouldUseMock()) {
      return mockComplaintsService.saveComplaint(record);
    }
    try {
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
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'NOT_CONFIGURED') {
        return mockComplaintsService.saveComplaint(record);
      }
      throw err;
    }
  },

  async updateComplaint(
    id: string,
    patch: Partial<Pick<ComplaintRecord, 'userReference' | 'status' | 'statuses'>>
  ): Promise<ComplaintRecord | null> {
    if (shouldUseMock()) {
      return mockComplaintsService.updateComplaint(id, patch);
    }
    try {
      const body: Record<string, unknown> = {};
      if (patch.userReference !== undefined) {
        body.userReference = patch.userReference;
      }
      if (patch.status === 'User says sent') {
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
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'NOT_CONFIGURED') {
        return mockComplaintsService.updateComplaint(id, patch);
      }
      throw err;
    }
  },

  async deleteComplaint(id: string): Promise<void> {
    if (shouldUseMock()) {
      return mockComplaintsService.deleteComplaint(id);
    }
    try {
      await apiFetch(`/api/complaints/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'NOT_CONFIGURED') {
        return mockComplaintsService.deleteComplaint(id);
      }
      throw err;
    }
  },

  async deleteAllForUser(uid: string): Promise<void> {
    if (shouldUseMock()) {
      return mockComplaintsService.deleteAllForUser(uid);
    }
    try {
      await apiFetch('/api/me', {
        method: 'DELETE',
      });
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'NOT_CONFIGURED') {
        return mockComplaintsService.deleteAllForUser(uid);
      }
      throw err;
    }
  },
};
