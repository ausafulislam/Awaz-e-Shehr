'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, Ban, HandMetal, PhoneCall, ShieldAlert, Users, Zap } from 'lucide-react';
import { getDictionary } from '@/i18n';
import { useAwazStore } from '@/store/useAwazStore';

export function SafetyAlertOverlay() {
  const router = useRouter();
  const language = useAwazStore((s) => s.language);
  const hazardOverlayOpen = useAwazStore((s) => s.hazardOverlayOpen);
  const setHazardOverlayOpen = useAwazStore((s) => s.setHazardOverlayOpen);
  const updateFields = useAwazStore((s) => s.updateFields);
  const reduceMotion = useAwazStore((s) => s.reduceMotion);

  const t = getDictionary(language);
  const isRtl = language === 'ur';

  useEffect(() => {
    if (!hazardOverlayOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setHazardOverlayOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hazardOverlayOpen, setHazardOverlayOpen]);

  const ruleIcons = [Ban, Users, Zap, PhoneCall];

  return (
    <AnimatePresence>
      {hazardOverlayOpen && (
        <motion.div
          dir={isRtl ? 'rtl' : 'ltr'}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduceMotion ? 0.15 : 0.25 }}
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="safety-alert-headline"
          className="fixed inset-0 z-[70] bg-page/96 backdrop-blur-xl flex flex-col overflow-y-auto border-4 border-emergency animate-hazard-border"
        >
          {/* Full-width Urgent Red Top Banner */}
          <div className="w-full bg-emergency text-on-emergency px-4 sm:px-8 py-4">
            <div className="w-[92%] max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <ShieldAlert className="w-6 h-6 shrink-0" />
                <span className="font-heading text-sm sm:text-base font-bold uppercase tracking-wider">
                  {t.safety.badge}
                </span>
              </div>
              <span className="text-xs sm:text-sm font-semibold px-3 py-1 rounded-full bg-on-emergency/15">
                {t.safety.pausedNote}
              </span>
            </div>
          </div>

          {/* Main Safety Guidance Content */}
          <div className="flex-1 w-[92%] max-w-4xl mx-auto py-8 sm:py-12 flex flex-col justify-center gap-8">
            <div className="flex flex-col sm:flex-row items-start gap-5">
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-emergency text-on-emergency flex items-center justify-center shrink-0 shadow-[0_0_40px_rgba(255,85,85,0.5)]">
                <AlertTriangle className="w-9 h-9 sm:w-10 sm:h-10" />
              </div>
              <div className="flex flex-col gap-3">
                <h1
                  id="safety-alert-headline"
                  className="font-heading text-3xl sm:text-5xl font-semibold text-white leading-tight"
                >
                  {t.safety.headline}
                </h1>
                <p className="text-base sm:text-lg text-secondary-text max-w-2xl">
                  {t.safety.subline}
                </p>
              </div>
            </div>

            {/* Actionable Safety Rules */}
            <ul className="rounded-[24px] bg-surface border border-emergency/40 divide-y divide-white/[0.08]">
              {t.safety.rules.map((rule, idx) => {
                const Icon = ruleIcons[idx] ?? HandMetal;
                return (
                  <li key={rule} className="p-4 sm:p-5 flex items-center gap-4">
                    <div className="w-10 h-10 rounded-full bg-emergency/15 text-emergency flex items-center justify-center shrink-0">
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className="text-sm sm:text-base text-white font-medium">{rule}</span>
                  </li>
                );
              })}
            </ul>

            {/* Primary Call 118 Action + Safe Exit */}
            <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
              <a
                href="tel:118"
                className="min-h-[56px] w-full sm:w-auto px-8 py-4 rounded-full bg-emergency hover:bg-emergency/90 text-on-emergency font-heading text-lg font-bold inline-flex items-center justify-center gap-3 shadow-[0_0_32px_rgba(255,85,85,0.45)] transition-transform active:scale-[0.97]"
              >
                <PhoneCall className="w-6 h-6" />
                <span>{t.safety.call118}</span>
              </a>

              <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => {
                    setHazardOverlayOpen(false);
                    updateFields({ hazardDetected: false, hazardNote: null });
                  }}
                  className="min-h-[48px] flex-1 sm:flex-initial px-5 py-3 rounded-full bg-surface-2 hover:bg-white/10 border border-white/10 text-sm font-medium text-white cursor-pointer"
                >
                  {t.safety.dismissDemo}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setHazardOverlayOpen(false);
                    router.push('/');
                  }}
                  className="min-h-[48px] flex-1 sm:flex-initial px-5 py-3 rounded-full bg-surface border border-white/10 text-sm font-medium text-secondary-text hover:text-white cursor-pointer"
                >
                  {t.safety.backHome}
                </button>
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
