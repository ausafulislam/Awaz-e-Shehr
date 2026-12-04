'use client';

import { getFirebaseConfigErrorMessage, isFirebaseBrowserConfigured } from '@/lib/firebaseClient';
import type { ComplaintFields, ComposedReport, Language } from '@/types/awaz';
import { ApiClientError, apiFetch } from './apiClient';
import type { AgentTurnResponse, IAgentService, ScenarioStep } from './interfaces';
import { mockAgentService } from './mockAgentService';

export const realAgentService: IAgentService = {
  async processUserInput(params: {
    input: string;
    currentFields: ComplaintFields;
    language: Language;
    pendingConfirmation?: {
      channelIds: ('ke_email' | 'ke_whatsapp')[];
      confirmed: boolean;
      readbackCompleted: boolean;
    } | null;
    userDisplayName?: string;
  }): Promise<AgentTurnResponse> {
    if (!isFirebaseBrowserConfigured()) {
      throw new ApiClientError(
        503,
        'NOT_CONFIGURED',
        getFirebaseConfigErrorMessage() || 'Firebase is not configured.'
      );
    }

    return await apiFetch<AgentTurnResponse>('/api/agent/turn', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  },

  composeReport(
    fields: ComplaintFields,
    language?: Language,
    userDisplayName?: string
  ): ComposedReport {
    return mockAgentService.composeReport(fields, language, userDisplayName);
  },

  getScenarioA(): ScenarioStep[] {
    return mockAgentService.getScenarioA();
  },

  getScenarioB(): ScenarioStep[] {
    return mockAgentService.getScenarioB();
  },
};
