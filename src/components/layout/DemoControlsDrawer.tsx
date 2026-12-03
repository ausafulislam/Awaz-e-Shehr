'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  Clock,
  MicOff,
  Play,
  SlidersHorizontal,
  WifiOff,
  X,
  ZapOff,
} from 'lucide-react';
import { useAwazStore } from '@/store/useAwazStore';
import { runScenario, stopActiveScenario } from '@/services/scenarioRunner';
import type { OrbState } from '@/types/awaz';

const ORB_STATES: OrbState[] = [
  'idle',
  'connecting',
  'listening',
  'thinking',
  'speaking',
  'muted',
  'error',
  'hazard',
];

export function DemoControlsDrawer() {
  const router = useRouter();

  const open = useAwazStore((s) => s.demoControlsOpen);
  const setOpen = useAwazStore((s) => s.setDemoControlsOpen);
  const orbState = useAwazStore((s) => s.orbState);
  const setOrbState = useAwazStore((s) => s.setOrbState);
  const audioLevel = useAwazStore((s) => s.audioLevel);
  const setAudioTelemetry = useAwazStore((s) => s.setAudioTelemetry);
  const setHazardOverlayOpen = useAwazStore((s) => s.setHazardOverlayOpen);
  const setMicPermission = useAwazStore((s) => s.setMicPermission);
  const setMicModalOpen = useAwazStore((s) => s.setMicModalOpen);
  const isOffline = useAwazStore((s) => s.isOffline);
  const setIsOffline = useAwazStore((s) => s.setIsOffline);
  const serviceUnavailable = useAwazStore((s) => s.serviceUnavailable);
  const setServiceUnavailable = useAwazStore((s) => s.setServiceUnavailable);
  const setSessionEndedModalOpen = useAwazStore((s) => s.setSessionEndedModalOpen);
  const addToast = useAwazStore((s) => s.addToast);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, setOpen]);

  const handleSliderChange = (val: number) => {
    const freq = Array.from({ length: 40 }, (_, i) => {
      const bell = Math.exp(-Math.pow((i - 20) / 14, 2));
      return Math.min(1, val * bell * (0.75 + 0.25 * Math.sin(i * 0.6)));
    });
    setAudioTelemetry(val, freq);
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-[65] flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="Demo Controls"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setOpen(false)}
            className="fixed inset-0 bg-deep/65 backdrop-blur-sm"
          />
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 32 }}
            className="relative z-10 w-full max-w-sm bg-surface border-l border-white/10 p-6 overflow-y-auto flex flex-col gap-6 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2 border-b border-white/[0.08] pb-4">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-5 h-5 text-primary" />
                <div>
                  <h2 className="font-heading text-base font-semibold text-white">
                    Demo Controls
                  </h2>
                  <p className="text-[11px] text-secondary-text">
                    Ctrl+Shift+D to toggle
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close Demo Controls"
                className="w-9 h-9 rounded-full bg-surface-2 hover:bg-white/10 flex items-center justify-center text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scripted Scenarios */}
            <section className="flex flex-col gap-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-secondary-text">
                Mock Agent Scenarios
              </h3>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  router.push('/voice');
                  setTimeout(() => runScenario('A', (path) => router.push(path)), 250);
                }}
                className="min-h-[48px] w-full px-4 py-3 rounded-2xl bg-primary text-on-primary text-sm font-semibold flex items-center justify-between cursor-pointer hover:bg-primary-bright transition-colors"
              >
                <span>Play Scenario A: Outage</span>
                <Play className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  router.push('/voice');
                  setTimeout(() => runScenario('B', (path) => router.push(path)), 250);
                }}
                className="min-h-[48px] w-full px-4 py-3 rounded-2xl bg-emergency/15 border border-emergency/40 text-emergency text-sm font-semibold flex items-center justify-between cursor-pointer hover:bg-emergency/25 transition-colors"
              >
                <span>Play Scenario B: Hazard</span>
                <AlertTriangle className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  stopActiveScenario();
                  setOrbState('idle');
                  addToast({ type: 'info', title: 'Scenario stopped' });
                }}
                className="min-h-[40px] w-full px-4 py-2 rounded-full bg-surface-2 border border-white/10 text-xs text-secondary-text hover:text-white cursor-pointer"
              >
                Stop active scenario
              </button>
            </section>

            {/* Force Orb State */}
            <section className="flex flex-col gap-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-secondary-text">
                Force Orb State
              </h3>
              <div className="grid grid-cols-2 gap-2">
                {ORB_STATES.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => {
                      stopActiveScenario();
                      setOrbState(s);
                      if (s === 'hazard') setHazardOverlayOpen(true);
                    }}
                    className={`min-h-[40px] px-3 py-2 rounded-xl text-xs font-medium capitalize border transition-colors cursor-pointer ${
                      orbState === s
                        ? 'bg-primary text-on-primary border-primary'
                        : 'bg-surface-2 text-white border-white/[0.08] hover:border-white/25'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </section>

            {/* Audio Level Slider */}
            <section className="flex flex-col gap-2">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="demo-level-slider" className="font-semibold uppercase tracking-wider text-secondary-text">
                  Orb Audio Level
                </label>
                <span className="font-mono text-primary">{audioLevel.toFixed(2)}</span>
              </div>
              <input
                id="demo-level-slider"
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={audioLevel}
                onChange={(e) => handleSliderChange(parseFloat(e.target.value))}
                className="w-full accent-[#C7FF32] cursor-pointer"
              />
            </section>

            {/* Error & Edge State Triggers */}
            <section className="flex flex-col gap-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-secondary-text">
                Error & Edge States
              </h3>

              <button
                type="button"
                onClick={() => {
                  setMicPermission('denied');
                  setMicModalOpen(true);
                  setOpen(false);
                }}
                className="min-h-[44px] w-full px-4 py-2.5 rounded-xl bg-surface-2 border border-white/[0.08] hover:border-white/20 text-xs font-medium text-white flex items-center gap-2.5 cursor-pointer"
              >
                <MicOff className="w-4 h-4 text-emergency" />
                <span>Trigger Mic Denied</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMicPermission('not-found');
                  setMicModalOpen(true);
                  setOpen(false);
                }}
                className="min-h-[44px] w-full px-4 py-2.5 rounded-xl bg-surface-2 border border-white/[0.08] hover:border-white/20 text-xs font-medium text-white flex items-center gap-2.5 cursor-pointer"
              >
                <MicOff className="w-4 h-4 text-lavender" />
                <span>Trigger No Microphone Found</span>
              </button>

              <button
                type="button"
                onClick={() => setIsOffline(!isOffline)}
                className={`min-h-[44px] w-full px-4 py-2.5 rounded-xl border text-xs font-medium flex items-center gap-2.5 cursor-pointer ${
                  isOffline
                    ? 'bg-emergency/20 border-emergency text-emergency'
                    : 'bg-surface-2 border-white/[0.08] text-white hover:border-white/20'
                }`}
              >
                <WifiOff className="w-4 h-4" />
                <span>{isOffline ? 'Restore Network' : 'Trigger Network Lost'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setServiceUnavailable(!serviceUnavailable);
                  setOpen(false);
                  router.push('/voice');
                }}
                className={`min-h-[44px] w-full px-4 py-2.5 rounded-xl border text-xs font-medium flex items-center gap-2.5 cursor-pointer ${
                  serviceUnavailable
                    ? 'bg-emergency/20 border-emergency text-emergency'
                    : 'bg-surface-2 border-white/[0.08] text-white hover:border-white/20'
                }`}
              >
                <ZapOff className="w-4 h-4" />
                <span>
                  {serviceUnavailable
                    ? 'Clear Quota Error'
                    : 'Trigger Quota / Service Error'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSessionEndedModalOpen(true);
                  setOpen(false);
                }}
                className="min-h-[44px] w-full px-4 py-2.5 rounded-xl bg-surface-2 border border-white/[0.08] hover:border-white/20 text-xs font-medium text-white flex items-center gap-2.5 cursor-pointer"
              >
                <Clock className="w-4 h-4 text-lavender" />
                <span>Trigger Session Timeout</span>
              </button>
            </section>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
