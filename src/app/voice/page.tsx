'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  ClipboardList,
  Keyboard,
  Lock,
  Mic,
  MicOff,
  PhoneOff,
  Send,
  SlidersHorizontal,
  ZapOff,
} from 'lucide-react';
import { AwazOrb } from '@/components/orb/AwazOrb';
import { VoiceWaveform } from '@/components/voice/VoiceWaveform';
import { TranscriptStream } from '@/components/voice/TranscriptStream';
import { ComplaintDetailsPanel } from '@/components/complaint/ComplaintDetailsPanel';
import { getDictionary } from '@/i18n';
import { registerLiveSessionTeardown, useAwazStore } from '@/store/useAwazStore';
import { agentService } from '@/services';
import { ApiClientError } from '@/services/apiClient';
import { MicLevelSource, SimulatedSpeechSource } from '@/services/audioSources';
import { checkHazardInText, detectUrduScript } from '@/lib/hazard';
import { isFirebaseBrowserConfigured } from '@/lib/firebaseClient';
import { GeminiLiveVoiceSession } from '@/lib/live/geminiLiveClient';
import {
  closeActiveLiveSession,
  getActiveLiveSession,
  setActiveLiveSession,
} from '@/lib/live/activeSessionRef';
import { runScenario, stopActiveScenario } from '@/services/scenarioRunner';

function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function VoiceAssistantPage() {
  const router = useRouter();

  const user = useAwazStore((s) => s.user);
  const authInitialized = useAwazStore((s) => s.authInitialized);
  const useMocks = useAwazStore((s) => s.useMocks);
  const firebaseConfigError = useAwazStore((s) => s.firebaseConfigError);
  const language = useAwazStore((s) => s.language);
  const setLanguage = useAwazStore((s) => s.setLanguage);
  const orbState = useAwazStore((s) => s.orbState);
  const setOrbState = useAwazStore((s) => s.setOrbState);
  const audioLevel = useAwazStore((s) => s.audioLevel);
  const frequencyData = useAwazStore((s) => s.frequencyData);
  const setAudioTelemetry = useAwazStore((s) => s.setAudioTelemetry);
  const isMuted = useAwazStore((s) => s.isMuted);
  const setIsMuted = useAwazStore((s) => s.setIsMuted);
  const textMode = useAwazStore((s) => s.textMode);
  const setTextMode = useAwazStore((s) => s.setTextMode);
  const micPermission = useAwazStore((s) => s.micPermission);
  const setMicPermission = useAwazStore((s) => s.setMicPermission);
  const setMicModalOpen = useAwazStore((s) => s.setMicModalOpen);
  const connectionState = useAwazStore((s) => s.connectionState);
  const setConnectionState = useAwazStore((s) => s.setConnectionState);
  const sessionActive = useAwazStore((s) => s.sessionActive);
  const setSessionActive = useAwazStore((s) => s.setSessionActive);
  const sessionSecondsElapsed = useAwazStore((s) => s.sessionSecondsElapsed);
  const tickSessionTimer = useAwazStore((s) => s.tickSessionTimer);
  const transcript = useAwazStore((s) => s.transcript);
  const addTranscriptMessage = useAwazStore((s) => s.addTranscriptMessage);
  const fields = useAwazStore((s) => s.fields);
  const updateFields = useAwazStore((s) => s.updateFields);
  const setHazardOverlayOpen = useAwazStore((s) => s.setHazardOverlayOpen);
  const serviceUnavailable = useAwazStore((s) => s.serviceUnavailable);
  const setServiceUnavailable = useAwazStore((s) => s.setServiceUnavailable);
  const demoControlsOpen = useAwazStore((s) => s.demoControlsOpen);
  const setDemoControlsOpen = useAwazStore((s) => s.setDemoControlsOpen);
  const isOffline = useAwazStore((s) => s.isOffline);
  const addToast = useAwazStore((s) => s.addToast);

  const [typedInput, setTypedInput] = useState('');
  const [sendingText, setSendingText] = useState(false);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [orbSize, setOrbSize] = useState(290);
  const [liveModeActive, setLiveModeActive] = useState(false);
  const [scenarioPlaying, setScenarioPlaying] = useState(false);

  const micSourceRef = useRef<MicLevelSource | null>(null);
  const simSourceRef = useRef<SimulatedSpeechSource | null>(null);
  const liveBootingRef = useRef(false);
  const t = getDictionary(language);

  const firebaseConfigured = isFirebaseBrowserConfigured();
  const configBlocked = !useMocks && Boolean(firebaseConfigError);
  const guestBlocked = !useMocks && !configBlocked && authInitialized && !user;

  // Responsive orb size (320px–1920px)
  useEffect(() => {
    const resize = () => {
      if (window.innerWidth < 400) setOrbSize(textMode ? 120 : 185);
      else if (window.innerWidth < 640) setOrbSize(textMode ? 140 : 215);
      else if (window.innerWidth < 1024) setOrbSize(textMode ? 180 : 270);
      else setOrbSize(textMode ? 200 : 300);
    };
    resize();
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, [textMode]);

  // 5-minute session cap timer
  useEffect(() => {
    if (!sessionActive) return;
    const id = setInterval(() => {
      tickSessionTimer();
    }, 1000);
    return () => clearInterval(id);
  }, [sessionActive, tickSessionTimer]);

  // Helper to tear down all audio/live resources
  const teardownAllAudio = useCallback(() => {
    stopActiveScenario();
    setScenarioPlaying(false);
    closeActiveLiveSession();
    setLiveModeActive(false);
    liveBootingRef.current = false;
    micSourceRef.current?.stop();
    micSourceRef.current = null;
    simSourceRef.current?.stop();
    simSourceRef.current = null;
  }, []);

  // Register global teardown for signOut & 5-minute cap + cleanup on unmount / tab close / backgrounding
  useEffect(() => {
    registerLiveSessionTeardown(teardownAllAudio);
    const onUnload = () => teardownAllAudio();
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        teardownAllAudio();
        setSessionActive(false);
        setOrbState('idle');
      }
    };
    window.addEventListener('beforeunload', onUnload);
    window.addEventListener('pagehide', onUnload);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('beforeunload', onUnload);
      window.removeEventListener('pagehide', onUnload);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      registerLiveSessionTeardown(null);
      teardownAllAudio();
    };
  }, [setOrbState, setSessionActive, teardownAllAudio]);

  // Start real Gemini Live session when sessionActive && voice mode && authenticated & configured
  const startRealLiveSession = useCallback(async () => {
    if (
      liveBootingRef.current ||
      getActiveLiveSession() ||
      scenarioPlaying ||
      useMocks ||
      !firebaseConfigured ||
      !user ||
      isOffline
    ) {
      return;
    }

    liveBootingRef.current = true;
    setServiceUnavailable(false);
    const session = new GeminiLiveVoiceSession((path) => router.push(path));
    setActiveLiveSession(session);

    try {
      await session.start({ withMic: !textMode });
      setLiveModeActive(true);
    } catch (err) {
      closeActiveLiveSession();
      setActiveLiveSession(null);
      setLiveModeActive(false);

      if (err instanceof ApiClientError && err.code === 'NOT_CONFIGURED') {
        setServiceUnavailable(true);
        setConnectionState('unavailable');
        setOrbState('error');
        addToast({
          type: 'error',
          title: 'Server not configured',
          description: err.message,
        });
        return;
      }

      if (
        err instanceof ApiClientError &&
        (err.code === 'GEMINI_QUOTA' || err.code === 'RATE_LIMITED' || err.status === 429)
      ) {
        setServiceUnavailable(true);
        setConnectionState('unavailable');
        setOrbState('error');
        return;
      }

      const domName = err instanceof DOMException ? err.name : err instanceof Error ? err.message : '';
      if (domName === 'NotFoundError' || domName === 'DevicesNotFoundError') {
        setMicPermission('not-found');
        setTextMode(true);
        setMicModalOpen(true);
        return;
      }
      if (domName === 'NotAllowedError' || domName === 'PermissionDeniedError') {
        setMicPermission('denied');
        setTextMode(true);
        setMicModalOpen(true);
        return;
      }
      if (domName === 'UNSUPPORTED_BROWSER') {
        setMicPermission('unsupported');
        setTextMode(true);
        setMicModalOpen(true);
        return;
      }

      setServiceUnavailable(true);
      setConnectionState('unavailable');
      setOrbState('error');
      addToast({
        type: 'error',
        title: t.system.unavailableTitle,
        description: err instanceof Error ? err.message : t.system.unavailableDesc,
      });
    } finally {
      liveBootingRef.current = false;
    }
  }, [
    addToast,
    firebaseConfigured,
    router,
    scenarioPlaying,
    setConnectionState,
    setMicModalOpen,
    setMicPermission,
    setOrbState,
    setServiceUnavailable,
    setTextMode,
    t.system.unavailableDesc,
    t.system.unavailableTitle,
    textMode,
    isOffline,
    useMocks,
    user,
  ]);

  // Auto-boot Live voice when user arrives at /voice with sessionActive (guarded against StrictMode double-mount)
  useEffect(() => {
    if (
      !sessionActive ||
      textMode ||
      scenarioPlaying ||
      useMocks ||
      !firebaseConfigured ||
      !user ||
      isOffline ||
      serviceUnavailable ||
      getActiveLiveSession() ||
      liveBootingRef.current
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      if (!getActiveLiveSession() && !liveBootingRef.current) {
        startRealLiveSession().catch(() => {});
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [
    firebaseConfigured,
    isOffline,
    scenarioPlaying,
    serviceUnavailable,
    sessionActive,
    startRealLiveSession,
    textMode,
    useMocks,
    user,
  ]);

  // Mock mode telemetry ONLY when NEXT_PUBLIC_USE_MOCKS === "true"
  useEffect(() => {
    if (
      !useMocks ||
      liveModeActive ||
      scenarioPlaying ||
      !sessionActive ||
      textMode ||
      isMuted ||
      orbState === 'idle' ||
      orbState === 'hazard'
    ) {
      micSourceRef.current?.stop();
      micSourceRef.current = null;
      return;
    }

    if (orbState === 'listening' && micPermission === 'granted' && !micSourceRef.current) {
      const mic = new MicLevelSource();
      micSourceRef.current = mic;
      const unsub = mic.subscribe((lvl, freq) => {
        setAudioTelemetry(lvl, Array.from(freq).slice(0, 40).map((v) => v / 255));
      });
      mic.start().catch((err) => {
        unsub();
        micSourceRef.current = null;
        const name = err instanceof Error ? err.message : '';
        if (name === 'UNSUPPORTED_BROWSER') setMicPermission('unsupported');
        else setMicPermission('denied');
        setTextMode(true);
        setMicModalOpen(true);
      });
    }
  }, [
    isMuted,
    liveModeActive,
    micPermission,
    orbState,
    scenarioPlaying,
    sessionActive,
    setAudioTelemetry,
    setMicModalOpen,
    setMicPermission,
    setTextMode,
    textMode,
    useMocks,
  ]);

  // Simulated speech telemetry ONLY when in mock mode speaking state
  useEffect(() => {
    if (!useMocks || liveModeActive || scenarioPlaying || orbState !== 'speaking') {
      simSourceRef.current?.stop();
      simSourceRef.current = null;
      return;
    }
    const sim = new SimulatedSpeechSource('speech');
    simSourceRef.current = sim;
    const unsub = sim.subscribe((lvl, freq) => {
      setAudioTelemetry(lvl, Array.from(freq).slice(0, 40).map((v) => v / 255));
    });
    return () => {
      unsub();
      sim.stop();
      simSourceRef.current = null;
    };
  }, [liveModeActive, orbState, scenarioPlaying, setAudioTelemetry, useMocks]);

  const handleToggleMic = async () => {
    if (liveBootingRef.current) return;
    if (isOffline) {
      addToast({
        type: 'error',
        title: t.voice.connectionLabels.offline,
        description: t.system.offlineBanner,
      });
      return;
    }
    if (configBlocked) {
      addToast({
        type: 'error',
        title: 'Firebase is not configured',
        description: firebaseConfigError || 'Missing Firebase client configuration.',
      });
      return;
    }
    if (guestBlocked) {
      router.push('/signin?next=voice');
      return;
    }

    if (textMode) {
      setTextMode(false);
      // If a live session wasn't started yet (or was text-only), start mic capture or reconnect
      const active = getActiveLiveSession();
      if (active) {
        try {
          await active.startMicrophoneCapture();
          setIsMuted(false);
        } catch {
          setMicPermission('denied');
          setTextMode(true);
          setMicModalOpen(true);
        }
        return;
      }
    }

    if (!sessionActive) {
      if (
        micPermission === 'denied' ||
        micPermission === 'not-found' ||
        micPermission === 'unsupported'
      ) {
        setMicModalOpen(true);
        return;
      }
      setSessionActive(true);
      setOrbState('connecting');

      if (!useMocks) {
        await startRealLiveSession();
      } else {
        setTimeout(() => {
          if (useAwazStore.getState().orbState === 'connecting') {
            useAwazStore.getState().setOrbState('listening');
          }
        }, 650);
      }
      return;
    }

    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    getActiveLiveSession()?.setMuted(nextMuted);
  };

  const handleToggleTextMode = () => {
    const nextTextMode = !textMode;
    setTextMode(nextTextMode);
    if (nextTextMode) {
      getActiveLiveSession()?.setMuted(true);
      setIsMuted(true);
    }
  };

  const handleEndCall = () => {
    teardownAllAudio();
    setSessionActive(false);
    setOrbState('idle');
    setAudioTelemetry(0, new Array(40).fill(0));
    router.push('/');
  };

  const handleSendText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (guestBlocked) {
      router.push('/signin?next=voice');
      return;
    }
    if (isOffline) {
      addToast({
        type: 'error',
        title: t.voice.connectionLabels.offline,
        description: t.system.offlineBanner,
      });
      return;
    }
    if (fields.hazardDetected) {
      setHazardOverlayOpen(true);
      return;
    }
    const text = typedInput.trim();
    if (!text || sendingText) return;

    const lastUserMsg = [...transcript].reverse().find((m) => m.sender === 'user')?.text ?? '';
    setTypedInput('');
    const isUrdu = detectUrduScript(text);
    addTranscriptMessage({ sender: 'user', text, isUrdu });

    // Immediate code-level hazard detection (single-turn and split cross-turn phrases)
    const directHazard = checkHazardInText(text);
    const hazard = directHazard.hazard
      ? directHazard
      : checkHazardInText(`${lastUserMsg} ${text}`.trim());
    if (hazard.hazard) {
      updateFields({ hazardDetected: true, hazardNote: hazard.matchedTerm });
      setHazardOverlayOpen(true);
      return;
    }

    // If a live Gemini WebSocket session is open, send typed turn in-session
    const activeLive = getActiveLiveSession();
    if (activeLive && liveModeActive) {
      activeLive.sendTextTurn(text);
      return;
    }

    setSendingText(true);
    setOrbState('thinking');
    try {
      const res = await agentService.processUserInput({
        input: text,
        currentFields: fields,
        language,
      });

      if (Object.keys(res.updatedFields).length > 0) {
        updateFields(res.updatedFields);
      }

      if (res.hazardTriggered) {
        setHazardOverlayOpen(true);
        return;
      }

      setOrbState('speaking');
      addTranscriptMessage({
        sender: 'agent',
        text: res.replyText,
        isUrdu: res.replyIsUrdu,
      });

      setTimeout(() => {
        if (useAwazStore.getState().orbState === 'speaking') {
          useAwazStore.getState().setOrbState(textMode ? 'idle' : 'listening');
        }
        if (res.readyForReview) {
          router.push('/review');
        }
      }, 1800);
    } catch (err) {
      setOrbState('error');
      addToast({
        type: 'error',
        title: t.system.unavailableTitle,
        description:
          err instanceof Error ? err.message : 'Could not reach the assistant. Please retry.',
      });
    } finally {
      setSendingText(false);
    }
  };

  const filledCount = [fields.category, fields.area, fields.startedAt, fields.impact].filter(
    Boolean
  ).length;

  const stateColor =
    orbState === 'hazard' || orbState === 'error'
      ? 'text-emergency'
      : orbState === 'thinking'
      ? 'text-lavender'
      : orbState === 'muted' || orbState === 'idle'
      ? 'text-secondary-text'
      : 'text-primary';

  // Guest gate when Firebase Auth IS configured and user is signed out
  if (guestBlocked) {
    return (
      <main className="min-h-[100dvh] w-full flex flex-col items-center justify-center px-4 py-12 bg-page">
        <div className="w-full max-w-md rounded-[28px] bg-surface border border-white/[0.08] p-6 sm:p-8 flex flex-col items-center text-center gap-5">
          <div className="w-14 h-14 rounded-full bg-primary/15 border border-primary/35 text-primary flex items-center justify-center">
            <Lock className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-heading text-2xl font-light text-white">
              {t.signin.title}
            </h1>
            <p className="text-sm text-secondary-text mt-2 leading-relaxed">
              {t.signin.subtitle}
            </p>
          </div>
          <div className="w-full flex flex-col gap-3">
            <Link
              href="/signin?next=voice"
              className="min-h-[48px] w-full px-6 py-3 rounded-full bg-primary hover:bg-primary-bright text-on-primary text-sm font-semibold inline-flex items-center justify-center gap-2"
            >
              {t.nav.signIn}
            </Link>
            <Link
              href="/"
              className="min-h-[48px] w-full px-6 py-3 rounded-full bg-surface-2 hover:bg-white/10 border border-white/10 text-sm font-medium text-white inline-flex items-center justify-center"
            >
              {t.voice.back}
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <div className="min-h-[100dvh] w-full flex flex-col justify-between bg-page overflow-x-hidden overscroll-y-none">
      {/* Minimal Voice Header — Logo mark + app name only (no tagline) + session telemetry */}
      <header className="relative z-30 w-full border-b border-white/[0.08] px-3 sm:px-8 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
        <div className="w-full max-w-[1340px] mx-auto flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => {
                teardownAllAudio();
                router.push('/');
              }}
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center gap-2 px-3 sm:px-4 py-2 rounded-full bg-surface hover:bg-surface-2 border border-white/[0.08] text-sm font-medium text-white transition-colors cursor-pointer shrink-0"
              aria-label={t.voice.back}
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">{t.voice.back}</span>
            </button>

            <Link
              href="/"
              className="hidden md:flex items-center gap-2.5 pl-1 pr-2 py-1 rounded-full focus-visible:outline-2 focus-visible:outline-primary shrink-0"
            >
              <span className="w-8 h-8 rounded-full bg-surface border border-white/10 flex items-center justify-center">
                <svg className="w-4 h-4 text-primary" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path
                    d="M4 12H7L9.5 6L13 18L15.5 10L17.5 12H20"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </span>
              <span className="font-heading text-base font-semibold text-white">
                {t.appName}
              </span>
            </Link>
          </div>

          {/* Center Status + 5-min Cap Timer */}
          <div className="flex flex-col items-center gap-0.5 min-w-0">
            <div className="flex items-center gap-2">
              <span className="md:hidden px-2.5 py-0.5 rounded-full bg-primary text-on-primary text-[11px] font-semibold truncate max-w-[110px]">
                {t.appName}
              </span>
              <span className="text-xs font-mono text-secondary-text tabular-nums">
                {formatTimer(sessionSecondsElapsed)} / 05:00
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-secondary-text">
              <span
                className={`w-2 h-2 rounded-full ${
                  connectionState === 'connected'
                    ? 'bg-primary'
                    : connectionState === 'connecting' || connectionState === 'reconnecting'
                    ? 'bg-lavender animate-pulse'
                    : 'bg-emergency'
                }`}
              />
              <span>{t.voice.connectionLabels[connectionState]}</span>
            </div>
          </div>

          {/* Right: Language + Mobile Details Button + Demo Toggle */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div className="hidden sm:flex items-center bg-surface border border-white/[0.08] rounded-full p-0.5">
              <button
                type="button"
                onClick={() => setLanguage('en')}
                className={`px-2.5 py-1 rounded-full text-xs font-medium cursor-pointer ${
                  language === 'en' ? 'bg-primary text-on-primary' : 'text-secondary-text'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLanguage('ur')}
                className={`px-2.5 py-1 rounded-full text-xs font-medium cursor-pointer ${
                  language === 'ur' ? 'bg-primary text-on-primary' : 'text-secondary-text'
                }`}
              >
                اردو
              </button>
            </div>

            <button
              type="button"
              onClick={() => setMobileSheetOpen(true)}
              className="lg:hidden min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-surface border border-white/[0.08] text-xs font-medium text-white cursor-pointer"
            >
              <ClipboardList className="w-4 h-4 text-primary" />
              <span className="hidden xs:inline sm:inline">{t.voice.viewDetails}</span>
              <span className="px-1.5 py-0.5 rounded-full bg-primary text-on-primary text-[10px] font-bold">
                {filledCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setDemoControlsOpen(!demoControlsOpen)}
              aria-label="Toggle Demo Controls"
              className="min-h-[44px] min-w-[44px] w-11 h-11 rounded-full bg-surface hover:bg-surface-2 border border-white/[0.08] flex items-center justify-center text-primary cursor-pointer"
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Grid: Voice / Chat Centerpiece + Desktop Details Panel */}
      <main className="flex-1 w-[92%] max-w-[1340px] mx-auto py-4 sm:py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        <section className="lg:col-span-8 flex flex-col items-center justify-between gap-4 min-h-[60dvh] min-w-0">
          {configBlocked && firebaseConfigError && (
            <div
              role="alert"
              className="w-full max-w-xl rounded-[24px] bg-emergency/15 border border-emergency p-4 text-xs sm:text-sm text-white"
            >
              {firebaseConfigError}
            </div>
          )}

          {/* Service Unavailable State */}
          {serviceUnavailable && (
            <div
              role="alert"
              className="w-full max-w-xl rounded-[24px] bg-surface border border-emergency/50 p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
            >
              <div className="flex items-start gap-3">
                <ZapOff className="w-5 h-5 text-emergency shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-white">
                    {t.system.unavailableTitle}
                  </p>
                  <p className="text-xs text-secondary-text mt-1">
                    {t.system.unavailableDesc}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={isOffline}
                  onClick={() => {
                    setServiceUnavailable(false);
                    setTextMode(false);
                    setSessionActive(true);
                    setOrbState('connecting');
                    if (!useMocks) {
                      startRealLiveSession().catch(() => {});
                    }
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-full bg-surface-2 hover:bg-white/10 border border-white/15 text-white text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  {t.voice.retryVoice}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setServiceUnavailable(false);
                    setTextMode(true);
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-full bg-primary text-on-primary text-xs font-semibold cursor-pointer"
                >
                  {t.system.useTextFallback}
                </button>
              </div>
            </div>
          )}

          {/* Orb + Waveform + State Label */}
          <div className="flex flex-col items-center gap-3">
            <AwazOrb state={orbState} level={audioLevel} size={orbSize} />
            <VoiceWaveform
              state={orbState}
              level={audioLevel}
              frequencyData={frequencyData}
            />
            <span
              className={`text-xs sm:text-sm font-semibold uppercase tracking-[0.18em] ${stateColor}`}
              role="status"
            >
              {t.orbStates[orbState]}
            </span>
          </div>

          {/* Transcript or Empty Prompt */}
          <div className="w-full max-w-2xl flex flex-col gap-3 min-w-0">
            {transcript.length === 0 ? (
              <div className="rounded-2xl bg-surface/70 border border-white/[0.08] p-4 text-center flex flex-col items-center gap-3">
                <p className="text-sm text-secondary-text">{t.voice.clearPrompt}</p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      closeActiveLiveSession();
                      setLiveModeActive(false);
                      setScenarioPlaying(true);
                      runScenario('A', (path) => {
                        setScenarioPlaying(false);
                        router.push(path);
                      });
                    }}
                    className="min-h-[44px] px-4 py-2 rounded-full bg-primary/15 border border-primary/40 text-primary text-xs font-medium hover:bg-primary/25 transition-colors cursor-pointer"
                  >
                    Play Demo: Outage Report
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      closeActiveLiveSession();
                      setLiveModeActive(false);
                      setScenarioPlaying(true);
                      runScenario('B', (path) => {
                        setScenarioPlaying(false);
                        router.push(path);
                      });
                    }}
                    className="min-h-[44px] px-4 py-2 rounded-full bg-emergency/15 border border-emergency/40 text-emergency text-xs font-medium hover:bg-emergency/25 transition-colors cursor-pointer"
                  >
                    Play Demo: Sparking Wire Hazard
                  </button>
                </div>
              </div>
            ) : (
              <TranscriptStream messages={transcript} chatMode={textMode} />
            )}

            {/* Text Mode Input + Suggested Prompt Chips */}
            {textMode && (
              <div className="flex flex-col gap-2.5">
                <div className="flex flex-wrap items-center gap-1.5" aria-label="Suggested complaint prompts">
                  {[
                    'Electricity outage since last night',
                    'Low voltage fluctuation',
                    'Transformer issue',
                    'Meter complaint',
                    'Billing issue',
                  ].map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => setTypedInput(prompt)}
                      className="min-h-[36px] px-3 py-1.5 rounded-full bg-surface border border-white/[0.08] hover:border-primary text-xs text-white/90 transition-colors cursor-pointer"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
                <form
                  onSubmit={handleSendText}
                  className="w-full flex items-center gap-2 bg-surface border border-white/15 rounded-full p-1.5 pl-4"
                >
                  <input
                    type="text"
                    value={typedInput}
                    onChange={(e) => setTypedInput(e.target.value)}
                    placeholder={t.voice.typePlaceholder}
                    className="flex-1 min-w-0 bg-transparent text-sm sm:text-base text-white placeholder:text-secondary-text focus:outline-none min-h-[44px]"
                  />
                  <button
                    type="submit"
                    disabled={!typedInput.trim() || sendingText}
                    aria-label={t.voice.send}
                    className="min-h-[44px] px-4 sm:px-5 py-2 rounded-full bg-primary hover:bg-primary-bright text-on-primary text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer shrink-0"
                  >
                    <Send className="w-4 h-4" />
                    <span className="hidden sm:inline">
                      {sendingText ? t.orbStates.thinking : t.voice.send}
                    </span>
                  </button>
                </form>
              </div>
            )}
          </div>
        </section>

        {/* Right Column: Desktop Structured Complaint Details Panel */}
        <div className="lg:col-span-4 min-w-0">
          <ComplaintDetailsPanel
            mobileSheetOpen={mobileSheetOpen}
            onCloseMobileSheet={() => setMobileSheetOpen(false)}
          />
        </div>
      </main>

      {/* Bottom Voice Controls Dock */}
      <footer className="relative z-20 w-full border-t border-white/[0.08] bg-page/90 backdrop-blur-md px-4 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="w-full max-w-md mx-auto flex items-center justify-between gap-6">
          {/* Toggle Keyboard / Voice Mode */}
          <button
            type="button"
            onClick={handleToggleTextMode}
            aria-label={textMode ? t.voice.switchToVoice : t.voice.switchToKeyboard}
            className={`min-w-[52px] min-h-[52px] rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
              textMode
                ? 'bg-lavender text-on-lavender border-lavender'
                : 'bg-surface hover:bg-surface-2 text-lavender border-white/10'
            }`}
          >
            {textMode ? <Mic className="w-5 h-5" /> : <Keyboard className="w-5 h-5" />}
          </button>

          {/* Primary Center Mic / Mute Button */}
          <div className="relative flex items-center justify-center">
            {orbState === 'listening' && (
              <span className="absolute -inset-3 rounded-full border border-primary/35 animate-ripple pointer-events-none" />
            )}
            <motion.button
              type="button"
              disabled={isOffline}
              whileTap={!isOffline ? { scale: 0.94 } : undefined}
              onClick={handleToggleMic}
              aria-label={isMuted ? t.voice.unmute : t.voice.mute}
              className={`relative w-[72px] h-[72px] rounded-full flex items-center justify-center shadow-xl transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary ${
                isMuted
                  ? 'bg-surface-2 text-secondary-text border border-white/15'
                  : 'bg-primary hover:bg-primary-bright text-on-primary shadow-[0_0_32px_rgba(199,255,50,0.4)]'
              }`}
            >
              {isMuted ? <MicOff className="w-7 h-7" /> : <Mic className="w-7 h-7" />}
            </motion.button>
          </div>

          {/* Red End Call Button */}
          <button
            type="button"
            onClick={handleEndCall}
            aria-label={t.voice.endCall}
            className="min-w-[52px] min-h-[52px] rounded-full bg-emergency/15 hover:bg-emergency text-emergency hover:text-on-emergency border border-emergency/40 flex items-center justify-center transition-colors cursor-pointer"
          >
            <PhoneOff className="w-5 h-5" />
          </button>
        </div>
      </footer>
    </div>
  );
}
