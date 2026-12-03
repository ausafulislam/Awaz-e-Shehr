'use client';

import { isFirebaseBrowserConfigured } from '@/lib/firebaseClient';
import type { ComplaintFields, ComposedReport, Language } from '@/types/awaz';
import { ApiClientError, apiFetch } from './apiClient';
import type { AgentTurnResponse, IAgentService, ScenarioStep } from './interfaces';
import { mockAgentService } from './mockAgentService';

export const realAgentService: IAgentService = {
  async processUserInput(params: {
    input: string;
    currentFields: ComplaintFields;
    language: Language;
  }): Promise<AgentTurnResponse> {
    if (!isFirebaseBrowserConfigured()) {
      return mockAgentService.processUserInput(params);
    }

    try {
      return await apiFetch<AgentTurnResponse>('/api/agent/turn', {
        method: 'POST',
        body: JSON.stringify(params),
      });
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'NOT_CONFIGURED') {
        return mockAgentService.processUserInput(params);
      }
      throw err;
    }
  },

  composeReport(fields: ComplaintFields, language?: Language): ComposedReport {
    return mockAgentService.composeReport(fields, language);
  },

  getScenarioA(): ScenarioStep[] {
    return mockAgentService.getScenarioA();
  },

  getScenarioB(): ScenarioStep[] {
    return mockAgentService.getScenarioB();
  },
};
