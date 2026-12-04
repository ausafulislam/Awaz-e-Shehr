'use client';

import { GoogleGenAI, Modality, type LiveServerMessage, type Session } from '@google/genai';
import { normalizeChannelIds } from '@/lib/confirmation';
import { checkHazardInText } from '@/lib/hazard';
import {
  hasArabicScript,
  hasDevanagari,
  needsScriptNormalization,
  normalizeTranscriptText,
  sanitizeInterimTranscript,
} from '@/lib/script';
import { executeConfirmedSubmit } from '@/lib/voiceSubmit';
import { apiFetch, ApiClientError } from '@/services/apiClient';
import { computeComplaintDraftHash, useAwazStore } from '@/store/useAwazStore';
import type { ComplaintCategory, ComplaintFields, ImpactLevel } from '@/types/awaz';

interface EphemeralSessionResponse {
  token: string;
  model: string;
  expiresAt: string;
}

interface ToolRouteResponse {
  ok: boolean;
  hazardTriggered?: boolean;
  matchedTerm?: string | null;
  awaitingConfirmation?: boolean;
  channelIds?: ('ke_email' | 'ke_whatsapp')[];
  updatedFields?: Partial<ComplaintFields>;
  channels?: { channelId: string; label: string; labelUr: string }[];
  report?: {
    emailSubject: string;
    emailBody: string;
    whatsappText: string;
  };
  instruction?: string;
  message?: string;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToInt16Array(base64: string): Int16Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Int16Array(bytes.buffer);
}

export class GeminiLiveVoiceSession {
  private session: Session | null = null;
  private inputCtx: AudioContext | null = null;
  private outputCtx: AudioContext | null = null;
  private micStream: MediaStream | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private micAnalyser: AnalyserNode | null = null;
  private outputAnalyser: AnalyserNode | null = null;
  private outputGain: GainNode | null = null;
  private activeSources = new Set<AudioBufferSourceNode>();
  private nextStartTime = 0;
  private telemetryRafId = 0;
  private closed = false;
  private muted = false;
  private interimUserId: string | null = null;
  private interimAgentId: string | null = null;
  private userTranscriptBuffer = '';
  private agentTranscriptBuffer = '';
  private recentUserHazardWindow = '';
  private readbackTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(private onNavigate?: (path: string) => void) {
    void this.onNavigate;
  }

  async start(options: { withMic: boolean }): Promise<{ model: string }> {
    const store = useAwazStore.getState();
    store.setConnectionState('connecting');
    store.setOrbState('connecting');

    // 1. Request single-use locked ephemeral token from authenticated server route
    const tokenResp = await apiFetch<EphemeralSessionResponse>('/api/live/session', {
      method: 'POST',
      body: JSON.stringify({}),
    });

    if (this.closed) {
      return { model: tokenResp.model };
    }

    // 2. Initialize 24 kHz output playback pipeline with GainNode + AnalyserNode
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.outputCtx = new AudioCtx({ sampleRate: 24000 });
    if (this.outputCtx.state === 'suspended') {
      this.outputCtx.resume().catch(() => {});
    }
    this.outputGain = this.outputCtx.createGain();
    this.outputGain.gain.value = 1;
    this.outputAnalyser = this.outputCtx.createAnalyser();
    this.outputAnalyser.fftSize = 256;
    this.outputAnalyser.smoothingTimeConstant = 0.72;
    this.outputGain.connect(this.outputAnalyser);
    this.outputAnalyser.connect(this.outputCtx.destination);

    // 3. Connect to Gemini Live API directly via WebSocket using ephemeral token (v1alpha)
    const ai = new GoogleGenAI({
      apiKey: tokenResp.token,
      httpOptions: { apiVersion: 'v1alpha' },
    });

    this.session = await ai.live.connect({
      model: tokenResp.model,
      config: {
        responseModalities: [Modality.AUDIO],
        inputAudioTranscription: {},
        outputAudioTranscription: {},
      },
      callbacks: {
        onopen: () => {
          if (this.closed) return;
          const s = useAwazStore.getState();
          s.setConnectionState('connected');
          s.setSessionActive(true);
          s.setOrbState(options.withMic && !this.muted ? 'listening' : 'idle');
        },
        onmessage: (message: LiveServerMessage) => {
          this.handleServerMessage(message);
        },
        onerror: () => {
          if (this.closed) return;
          const s = useAwazStore.getState();
          s.setServiceUnavailable(true);
          s.setConnectionState('unavailable');
          s.setSessionActive(false);
          if (s.orbState !== 'hazard') {
            s.setOrbState('error');
          }
          this.close();
        },
        onclose: () => {
          if (this.closed) return;
          this.handleUnexpectedClose();
        },
      },
    });

    if (options.withMic) {
      await this.startMicrophoneCapture();
    }

    this.startTelemetryLoop();
    return { model: tokenResp.model };
  }

  async startMicrophoneCapture(): Promise<void> {
    if (this.closed || this.micStream) return;
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      throw new Error('UNSUPPORTED_BROWSER');
    }

    this.micStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
      video: false,
    });

    this.micStream.getAudioTracks().forEach((track) => {
      track.onended = () => {
        if (this.closed || this.muted) return;
        this.stopMicrophoneCapture();
        const store = useAwazStore.getState();
        store.setMicPermission('denied');
        store.setTextMode(true);
        store.setIsMuted(true);
        store.addToast({
          type: 'warning',
          title: 'Microphone disconnected',
          description: 'Switched to text mode. You can continue typing or re-enable your mic.',
        });
      };
    });

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.inputCtx = new AudioCtx();
    if (this.inputCtx.state === 'suspended') {
      await this.inputCtx.resume().catch(() => {});
    }
    await this.inputCtx.audioWorklet.addModule('/pcm-processor.js');

    const source = this.inputCtx.createMediaStreamSource(this.micStream);
    this.micAnalyser = this.inputCtx.createAnalyser();
    this.micAnalyser.fftSize = 256;
    this.micAnalyser.smoothingTimeConstant = 0.72;
    source.connect(this.micAnalyser);

    this.workletNode = new AudioWorkletNode(this.inputCtx, 'pcm-16k-processor');
    this.workletNode.port.onmessage = (event: MessageEvent<ArrayBuffer>) => {
      if (this.closed || this.muted || !this.session) return;
      const base64 = arrayBufferToBase64(event.data);
      try {
        this.session.sendRealtimeInput({
          audio: {
            data: base64,
            mimeType: 'audio/pcm;rate=16000',
          },
        });
      } catch {
        // Session may have just closed
      }
    };

    source.connect(this.workletNode);
    // Keep worklet graph alive silently without monitoring mic out to speakers
    const silentGain = this.inputCtx.createGain();
    silentGain.gain.value = 0;
    this.workletNode.connect(silentGain);
    silentGain.connect(this.inputCtx.destination);

    useAwazStore.getState().setMicPermission('granted');
  }

  stopMicrophoneCapture(): void {
    if (this.workletNode) {
      this.workletNode.port.onmessage = null;
      this.workletNode.disconnect();
      this.workletNode = null;
    }
    if (this.micStream) {
      this.micStream.getTracks().forEach((tr) => tr.stop());
      this.micStream = null;
    }
    if (this.inputCtx && this.inputCtx.state !== 'closed') {
      this.inputCtx.close().catch(() => {});
      this.inputCtx = null;
    }
    this.micAnalyser = null;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted && this.session) {
      try {
        this.session.sendRealtimeInput({ audioStreamEnd: true });
      } catch {
        // ignore
      }
    }
  }

  /**
   * Sends typed text into the active Live session using ordered sendClientContent.
   */
  sendTextTurn(text: string): void {
    if (!this.session || this.closed) return;
    this.session.sendClientContent({
      turns: [{ role: 'user', parts: [{ text }] }],
      turnComplete: true,
    });
    useAwazStore.getState().setOrbState('thinking');
  }

  /**
   * Notifies the model of a user-approved UI outcome in plain text.
   */
  sendOutcomeNotice(plainText: string): void {
    if (!this.session || this.closed) return;
    try {
      this.session.sendClientContent({
        turns: [{ role: 'user', parts: [{ text: plainText }] }],
        turnComplete: true,
      });
    } catch {
      // ignore if session already ended
    }
  }

  private handleServerMessage(message: LiveServerMessage): void {
    if (this.closed) return;
    const store = useAwazStore.getState();

    // GoAway / impending timeout notice
    if (message.goAway) {
      store.addToast({
        type: 'warning',
        title: 'Voice session ending soon',
        description: 'Your collected details are preserved.',
      });
    }

    const content = message.serverContent;

    // Interruption: clear audio queue immediately
    if (content?.interrupted) {
      this.clearPlaybackQueue();
      if (store.pendingConfirmation?.status === 'awaiting' && !store.pendingConfirmation.readbackCompleted) {
        if (this.agentTranscriptBuffer.trim().length > 0) {
          store.markConfirmationReadbackComplete();
        }
      }
      this.finalizeAgentTranscript();
      store.setOrbState(this.muted ? 'muted' : 'listening');
    }

    // User interim & final transcription
    const interimUser = content?.interimInputTranscription?.text;
    if (interimUser) {
      this.runHazardCheck(`${this.recentUserHazardWindow} ${interimUser}`);
      const sanitized = sanitizeInterimTranscript(interimUser);
      if (this.interimUserId) {
        store.updateTranscriptMessage(this.interimUserId, {
          text: sanitized.displayText,
          isUrdu: sanitized.isUrdu,
          isInterim: true,
        });
      } else {
        this.interimUserId = store.addTranscriptMessage({
          sender: 'user',
          text: sanitized.displayText,
          isUrdu: sanitized.isUrdu,
          isInterim: true,
        });
      }
    }

    const inputTranscript = content?.inputTranscription?.text;
    if (inputTranscript) {
      this.userTranscriptBuffer += inputTranscript;
      this.recentUserHazardWindow = `${this.recentUserHazardWindow} ${inputTranscript}`.slice(-500);
      this.runHazardCheck(this.recentUserHazardWindow);
      const rawUser = this.userTranscriptBuffer.trim();
      const safeUserDisplay = hasDevanagari(rawUser) ? '...' : rawUser;
      if (this.interimUserId) {
        store.updateTranscriptMessage(this.interimUserId, {
          text: safeUserDisplay,
          isUrdu: hasArabicScript(safeUserDisplay),
          isInterim: false,
        });
      } else {
        this.interimUserId = store.addTranscriptMessage({
          sender: 'user',
          text: safeUserDisplay,
          isUrdu: hasArabicScript(safeUserDisplay),
          isInterim: false,
        });
      }
    }

    // Model output transcription
    const outputTranscript = content?.outputTranscription?.text;
    if (outputTranscript) {
      // Finalize user turn bubble once model starts responding
      this.finalizeUserTranscript();
      this.agentTranscriptBuffer += outputTranscript;
      const rawAgent = this.agentTranscriptBuffer.trim();
      const safeAgentDisplay = hasDevanagari(rawAgent) ? '...' : rawAgent;
      if (this.interimAgentId) {
        store.updateTranscriptMessage(this.interimAgentId, {
          text: safeAgentDisplay,
          isUrdu: hasArabicScript(safeAgentDisplay),
          isInterim: false,
        });
      } else {
        this.interimAgentId = store.addTranscriptMessage({
          sender: 'agent',
          text: safeAgentDisplay,
          isUrdu: hasArabicScript(safeAgentDisplay),
          isInterim: false,
        });
      }
    }

    // Model turn parts (24kHz PCM audio + optional text)
    if (content?.modelTurn?.parts?.length) {
      this.finalizeUserTranscript();
      for (const part of content.modelTurn.parts) {
        if (part.inlineData?.data) {
          if (store.orbState !== 'hazard') {
            store.setOrbState('speaking');
          }
          this.enqueuePcm24kAudio(part.inlineData.data);
        }
        if (part.text && !outputTranscript) {
          this.agentTranscriptBuffer += part.text;
          const rawAgent = this.agentTranscriptBuffer.trim();
          const safeAgentDisplay = hasDevanagari(rawAgent) ? '...' : rawAgent;
          if (this.interimAgentId) {
            store.updateTranscriptMessage(this.interimAgentId, {
              text: safeAgentDisplay,
              isUrdu: hasArabicScript(safeAgentDisplay),
              isInterim: false,
            });
          } else {
            this.interimAgentId = store.addTranscriptMessage({
              sender: 'agent',
              text: safeAgentDisplay,
              isUrdu: hasArabicScript(safeAgentDisplay),
              isInterim: false,
            });
          }
        }
      }
    }

    // Waiting for user / turn complete transitions
    if (content?.waitingForInput) {
      this.finalizeUserTranscript();
      if (store.pendingConfirmation?.status === 'awaiting' && !store.pendingConfirmation.readbackCompleted) {
        store.markConfirmationReadbackComplete();
      }
      if (store.orbState !== 'hazard') {
        store.setOrbState('thinking');
      }
    }

    if (content?.turnComplete) {
      this.finalizeAgentTranscript();
      if (store.pendingConfirmation?.status === 'awaiting' && !store.pendingConfirmation.readbackCompleted) {
        store.markConfirmationReadbackComplete();
      }
      if (store.orbState !== 'hazard' && this.activeSources.size === 0) {
        store.setOrbState(this.muted ? 'muted' : store.textMode ? 'idle' : 'listening');
      }
    }

    // Model-callable tools -> forwarded to authenticated server routes / deterministic submitter
    if (message.toolCall?.functionCalls?.length) {
      this.finalizeUserTranscript();
      this.handleToolCalls(message.toolCall.functionCalls).catch(() => {});
    }
  }

  private async normalizeMessageInBackground(messageId: string, rawText: string) {
    const uiLanguage = useAwazStore.getState().language;
    if (!needsScriptNormalization(rawText, uiLanguage)) {
      return;
    }
    const normalized = await normalizeTranscriptText(rawText, uiLanguage);
    const currentStore = useAwazStore.getState();
    if (!currentStore.user) return;
    currentStore.updateTranscriptMessage(messageId, {
      text: normalized.text,
      isUrdu: normalized.isUrdu,
      isInterim: false,
    });
  }

  private finalizeUserTranscript() {
    const id = this.interimUserId;
    const raw = this.userTranscriptBuffer.trim();
    this.interimUserId = null;
    this.userTranscriptBuffer = '';
    if (raw) {
      useAwazStore.getState().processConfirmationUtterance(raw);
    }
    if (id && raw) {
      void this.normalizeMessageInBackground(id, raw);
    }
  }

  private finalizeAgentTranscript() {
    const id = this.interimAgentId;
    const raw = this.agentTranscriptBuffer.trim();
    this.interimAgentId = null;
    this.agentTranscriptBuffer = '';
    if (id && raw) {
      void this.normalizeMessageInBackground(id, raw);
    }
  }

  private runHazardCheck(text: string) {
    const check = checkHazardInText(text);
    if (check.hazard) {
      const store = useAwazStore.getState();
      if (store.hazardOverlayOpen && store.fields.hazardDetected) {
        return;
      }
      store.updateFields({
        hazardDetected: true,
        hazardNote: check.matchedTerm,
      });
      store.setHazardOverlayOpen(true);
      this.clearPlaybackQueue();
    }
  }

  private async handleToolCalls(
    calls: { id?: string; name?: string; args?: Record<string, unknown> }[]
  ) {
    const functionResponses: {
      id?: string;
      name?: string;
      response: Record<string, unknown>;
    }[] = [];

    for (const call of calls) {
      if (!call.name) continue;
      try {
        if (call.name === 'submit_complaint') {
          const rawChannelIds = Array.isArray(call.args?.channelIds)
            ? (call.args.channelIds as string[])
            : undefined;
          const outcome = await executeConfirmedSubmit({
            channelIds: rawChannelIds,
            triggerSource: 'voice_tool',
          });
          functionResponses.push({
            id: call.id,
            name: call.name,
            response: outcome as unknown as Record<string, unknown>,
          });
          continue;
        }

        const result = await apiFetch<ToolRouteResponse>(
          `/api/tools/${encodeURIComponent(call.name)}`,
          {
            method: 'POST',
            body: JSON.stringify(call.args ?? {}),
          }
        );

        const store = useAwazStore.getState();
        if (result.updatedFields) {
          const safePatch: Partial<ComplaintFields> = {};
          if (result.updatedFields.category) {
            safePatch.category = result.updatedFields.category as ComplaintCategory;
          }
          if (typeof result.updatedFields.categoryConfidence === 'number') {
            safePatch.categoryConfidence = result.updatedFields.categoryConfidence;
          }
          if (result.updatedFields.area) safePatch.area = result.updatedFields.area;
          if (result.updatedFields.startedAt) safePatch.startedAt = result.updatedFields.startedAt;
          if (result.updatedFields.impact) {
            safePatch.impact = result.updatedFields.impact as ImpactLevel;
          }
          if (result.updatedFields.consumerNumber) {
            safePatch.consumerNumber = result.updatedFields.consumerNumber;
          }
          if (result.updatedFields.summary) safePatch.summary = result.updatedFields.summary;
          if (result.updatedFields.hazardDetected) {
            safePatch.hazardDetected = true;
            safePatch.hazardNote = result.updatedFields.hazardNote ?? null;
          }
          store.updateFields(safePatch);
        }

        if (result.hazardTriggered) {
          store.setHazardOverlayOpen(true);
          this.clearPlaybackQueue();
        }

        if (call.name === 'request_send_confirmation' && !store.fields.hazardDetected && !store.hazardOverlayOpen) {
          const latestFields = useAwazStore.getState().fields;
          const channelIds = normalizeChannelIds(result.channelIds);
          store.setPendingConfirmation({
            draftHash: computeComplaintDraftHash(latestFields),
            channelIds,
            confirmed: false,
            readbackCompleted: false,
            status: 'awaiting',
          });
          if (this.readbackTimer) {
            clearTimeout(this.readbackTimer);
          }
          // Safety fallback in case model spoke confirmation prompt before invoking tool
          this.readbackTimer = setTimeout(() => {
            if (!this.closed && this.activeSources.size === 0) {
              useAwazStore.getState().markConfirmationReadbackComplete();
            }
          }, 900);
        }

        functionResponses.push({
          id: call.id,
          name: call.name,
          response: result as unknown as Record<string, unknown>,
        });
      } catch (err) {
        const msg =
          err instanceof ApiClientError ? err.message : 'Tool execution rejected by server.';
        functionResponses.push({
          id: call.id,
          name: call.name,
          response: { ok: false, error: msg },
        });
      }
    }

    if (this.session && !this.closed && functionResponses.length > 0) {
      try {
        this.session.sendToolResponse({ functionResponses });
      } catch {
        // ignore
      }
    }
  }

  private enqueuePcm24kAudio(base64Pcm: string): void {
    if (!this.outputCtx || !this.outputGain) return;
    if (this.outputCtx.state === 'suspended') {
      this.outputCtx.resume().catch(() => {});
    }

    const int16 = base64ToInt16Array(base64Pcm);
    if (int16.length === 0) return;

    const float32 = new Float32Array(int16.length);
    for (let i = 0; i < int16.length; i++) {
      float32[i] = int16[i] / 0x8000;
    }

    const buffer = this.outputCtx.createBuffer(1, float32.length, 24000);
    buffer.copyToChannel(float32, 0);

    const source = this.outputCtx.createBufferSource();
    source.buffer = buffer;
    source.connect(this.outputGain);

    const now = this.outputCtx.currentTime;
    if (this.nextStartTime < now) {
      this.nextStartTime = now + 0.02;
    }

    source.onended = () => {
      this.activeSources.delete(source);
      if (this.activeSources.size === 0 && !this.closed) {
        const s = useAwazStore.getState();
        if (s.pendingConfirmation?.status === 'awaiting' && !s.pendingConfirmation.readbackCompleted) {
          s.markConfirmationReadbackComplete();
        }
        if (s.orbState === 'speaking') {
          s.setOrbState(this.muted ? 'muted' : s.textMode ? 'idle' : 'listening');
        }
      }
    };

    this.activeSources.add(source);
    source.start(this.nextStartTime);
    this.nextStartTime += buffer.duration;
  }

  private clearPlaybackQueue(): void {
    this.activeSources.forEach((src) => {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // ignore already stopped
      }
    });
    this.activeSources.clear();
    this.nextStartTime = 0;
  }

  private startTelemetryLoop(): void {
    const timeData = new Uint8Array(256);
    const freqData = new Uint8Array(128);
    let smoothed = 0;

    const tick = () => {
      if (this.closed) return;
      const store = useAwazStore.getState();
      const activeAnalyser =
        store.orbState === 'speaking' && this.activeSources.size > 0
          ? this.outputAnalyser
          : !this.muted && store.orbState === 'listening'
          ? this.micAnalyser
          : null;

      if (activeAnalyser) {
        activeAnalyser.getByteTimeDomainData(timeData);
        activeAnalyser.getByteFrequencyData(freqData);
        let sumSquares = 0;
        for (let i = 0; i < timeData.length; i++) {
          const n = (timeData[i] - 128) / 128;
          sumSquares += n * n;
        }
        const rms = Math.sqrt(sumSquares / timeData.length);
        const boosted = Math.min(1, rms * 3.6);
        const alpha = boosted > smoothed ? 0.4 : 0.16;
        smoothed += (boosted - smoothed) * alpha;
        const bars = Array.from(freqData.slice(0, 40)).map((v) => v / 255);
        store.setAudioTelemetry(smoothed, bars);
      } else {
        smoothed *= 0.82;
        if (smoothed < 0.01) smoothed = 0;
        store.setAudioTelemetry(smoothed, new Array(40).fill(smoothed * 0.25));
      }

      this.telemetryRafId = requestAnimationFrame(tick);
    };

    this.telemetryRafId = requestAnimationFrame(tick);
  }

  private handleUnexpectedClose(): void {
    this.closed = true;
    this.session = null;
    const store = useAwazStore.getState();
    store.setSessionActive(false);
    store.setServiceUnavailable(true);
    store.setConnectionState(store.isOffline ? 'offline' : 'unavailable');
    if (store.orbState !== 'hazard') {
      store.setOrbState('error');
    }
    this.cleanupResources();
  }

  private cleanupResources(): void {
    if (this.readbackTimer) {
      clearTimeout(this.readbackTimer);
      this.readbackTimer = null;
    }
    if (this.telemetryRafId) {
      cancelAnimationFrame(this.telemetryRafId);
      this.telemetryRafId = 0;
    }
    this.clearPlaybackQueue();
    this.stopMicrophoneCapture();
    if (this.outputCtx && this.outputCtx.state !== 'closed') {
      this.outputCtx.close().catch(() => {});
      this.outputCtx = null;
    }
    this.outputAnalyser = null;
    this.outputGain = null;
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    try {
      this.session?.close();
    } catch {
      // ignore
    }
    this.session = null;
    this.cleanupResources();
    useAwazStore.getState().setAudioTelemetry(0, new Array(40).fill(0));
  }
}
