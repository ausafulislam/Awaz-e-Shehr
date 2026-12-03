'use client';

import React from 'react';
import { Clock, RefreshCw } from 'lucide-react';
import { getDictionary } from '@/i18n';
import { useAwazStore } from '@/store/useAwazStore';
import { ModalShell } from '@/components/ui/ModalShell';

export function SessionEndedModal() {
  const language = useAwazStore((s) => s.language);
  const sessionEndedModalOpen = useAwazStore((s) => s.sessionEndedModalOpen);
  const setSessionEndedModalOpen = useAwazStore((s) => s.setSessionEndedModalOpen);
  const resetSessionTimer = useAwazStore((s) => s.resetSessionTimer);
  const setSessionActive = useAwazStore((s) => s.setSessionActive);
  const setOrbState = useAwazStore((s) => s.setOrbState);
  const setTextMode = useAwazStore((s) => s.setTextMode);

  const t = getDictionary(language);

  const handleReconnect = () => {
    resetSessionTimer();
    setSessionEndedModalOpen(false);
    setSessionActive(true);
    setOrbState('connecting');
    setTimeout(() => {
      if (useAwazStore.getState().orbState === 'connecting') {
        useAwazStore.getState().setOrbState('listening');
      }
    }, 800);
  };

  return (
    <ModalShell
      open={sessionEndedModalOpen}
      onClose={() => setSessionEndedModalOpen(false)}
      ariaLabel={t.system.sessionEndedTitle}
    >
      <div className="flex flex-col gap-5">
        <div className="flex items-start gap-3">
          <div className="w-12 h-12 rounded-full bg-lavender/15 border border-lavender/35 text-lavender flex items-center justify-center shrink-0">
            <Clock className="w-6 h-6" />
          </div>
          <div>
            <h2 className="font-heading text-xl font-semibold text-white">
              {t.system.sessionEndedTitle}
            </h2>
            <p className="text-sm text-secondary-text mt-1 leading-relaxed">
              {t.system.sessionEndedDesc}
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <button
            type="button"
            onClick={handleReconnect}
            className="flex-1 min-h-[48px] px-6 py-3 rounded-full bg-primary hover:bg-primary-bright text-on-primary text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all active:scale-[0.97] cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            <span>{t.system.reconnectBtn}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSessionEndedModalOpen(false);
              setTextMode(true);
            }}
            className="min-h-[48px] px-6 py-3 rounded-full bg-surface-2 hover:bg-white/10 border border-white/10 text-sm font-medium text-white cursor-pointer"
          >
            {t.system.useTextFallback}
          </button>
        </div>
      </div>
    </ModalShell>
  );
}
