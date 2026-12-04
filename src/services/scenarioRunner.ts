'use client';

import { agentService } from '@/services';
import { SimulatedSpeechSource } from '@/services/audioSources';
import { computeComplaintDraftHash, useAwazStore } from '@/store/useAwazStore';
import { detectUrduScript } from '@/lib/hazard';

let activeTimers: ReturnType<typeof setTimeout>[] = [];
let activeSpeechSim: SimulatedSpeechSource | null = null;
let unsubscribeSim: (() => void) | null = null;

export function stopActiveScenario() {
  activeTimers.forEach((t) => clearTimeout(t));
  activeTimers = [];
  if (unsubscribeSim) {
    unsubscribeSim();
    unsubscribeSim = null;
  }
  if (activeSpeechSim) {
    activeSpeechSim.stop();
    activeSpeechSim = null;
  }
}

export function runScenario(
  scenario: 'A' | 'B',
  onNavigate?: (path: string) => void
) {
  stopActiveScenario();

  const store = useAwazStore.getState();
  store.clearTranscript();
  store.clearFields();
  store.setHazardOverlayOpen(false);
  store.setServiceUnavailable(false);
  store.setIsOffline(false);
  store.resetSessionTimer();
  store.setSessionActive(true);
  store.setTextMode(false);

  const steps =
    scenario === 'A' ? agentService.getScenarioA() : agentService.getScenarioB();

  // Start simulated speech envelope so orb & waveform animate organically during scenario
  activeSpeechSim = new SimulatedSpeechSource('speech');
  unsubscribeSim = activeSpeechSim.subscribe((level, freq) => {
    const state = useAwazStore.getState();
    if (state.orbState === 'listening' || state.orbState === 'speaking') {
      state.setAudioTelemetry(level, Array.from(freq).slice(0, 40).map((v) => v / 255));
    } else if (state.orbState === 'idle' || state.orbState === 'muted') {
      state.setAudioTelemetry(0, new Array(40).fill(0));
    }
  });

  let cumulativeDelay = 0;
  let interimMsgId: string | null = null;

  steps.forEach((step) => {
    cumulativeDelay += step.delayMs;
    const timer = setTimeout(() => {
      const currentStore = useAwazStore.getState();
      currentStore.setOrbState(step.orbState);

      if (step.fieldUpdates) {
        currentStore.updateFields(step.fieldUpdates);
      }

      if (step.text && step.speaker) {
        const isUrdu = step.isUrdu ?? detectUrduScript(step.text);
        if (step.interim) {
          interimMsgId = currentStore.addTranscriptMessage({
            sender: step.speaker,
            text: step.text,
            isUrdu,
            isInterim: true,
          });
        } else if (interimMsgId && step.speaker === 'user') {
          currentStore.updateTranscriptMessage(interimMsgId, {
            text: step.text,
            isInterim: false,
          });
          interimMsgId = null;
        } else {
          currentStore.addTranscriptMessage({
            sender: step.speaker,
            text: step.text,
            isUrdu,
            isInterim: false,
          });
        }
      }

      if (step.requestConfirmation) {
        const latestFields = useAwazStore.getState().fields;
        currentStore.setPendingConfirmation({
          draftHash: computeComplaintDraftHash(latestFields),
          channelIds: step.requestConfirmation.channelIds,
          confirmed: false,
          readbackCompleted: true,
          status: 'awaiting',
        });
      }

      if (step.triggerHazard) {
        currentStore.setHazardOverlayOpen(true);
        currentStore.setSessionActive(false);
        stopActiveScenario();
      }

      if (step.navigateToReview) {
        currentStore.setSessionActive(false);
        stopActiveScenario();
        if (onNavigate) {
          onNavigate('/review');
        }
      } else if (step.orbState === 'idle') {
        currentStore.setSessionActive(false);
        stopActiveScenario();
      }
    }, cumulativeDelay);

    activeTimers.push(timer);
  });
}
