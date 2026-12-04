'use client';

import React, { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, Keyboard, Mic, MicOff, VolumeX } from 'lucide-react';
import { getDictionary } from '@/i18n';
import { useAwazStore } from '@/store/useAwazStore';
import { ModalShell } from '@/components/ui/ModalShell';

export function MicPermissionModal() {
  const router = useRouter();
  const language = useAwazStore((s) => s.language);
  const micModalOpen = useAwazStore((s) => s.micModalOpen);
  const setMicModalOpen = useAwazStore((s) => s.setMicModalOpen);
  const micPermission = useAwazStore((s) => s.micPermission);
  const setMicPermission = useAwazStore((s) => s.setMicPermission);
  const setTextMode = useAwazStore((s) => s.setTextMode);
  const setSessionActive = useAwazStore((s) => s.setSessionActive);
  const setOrbState = useAwazStore((s) => s.setOrbState);

  const [checking, setChecking] = useState(false);
  const checkingRef = useRef(false);
  const t = getDictionary(language);

  const handleRequestMic = async () => {
    if (checkingRef.current) return;
    checkingRef.current = true;
    setChecking(true);
    if (
      typeof window === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setMicPermission('unsupported');
      setChecking(false);
      checkingRef.current = false;
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      // Immediately release test stream; Voice screen creates its own live analyser when mounted
      stream.getTracks().forEach((tr) => tr.stop());
      setMicPermission('granted');
      setTextMode(false);
      setSessionActive(true);
      setOrbState('connecting');
      setMicModalOpen(false);
      router.push('/voice');
    } catch (err) {
      const name = err instanceof DOMException ? err.name : '';
      if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setMicPermission('not-found');
      } else {
        setMicPermission('denied');
      }
    } finally {
      checkingRef.current = false;
      setChecking(false);
    }
  };

  const handleUseText = () => {
    if (checkingRef.current) return;
    setTextMode(true);
    setSessionActive(true);
    setOrbState('idle');
    setMicModalOpen(false);
    router.push('/voice');
  };

  const isErrorState =
    micPermission === 'denied' ||
    micPermission === 'not-found' ||
    micPermission === 'unsupported';

  return (
    <ModalShell
      open={micModalOpen}
      onClose={() => setMicModalOpen(false)}
      ariaLabel={t.mic.preTitle}
    >
      <div className="flex flex-col gap-5">
        {!isErrorState && (
          <>
            <div className="flex items-start gap-3">
              <div className="w-12 h-12 rounded-full bg-primary text-on-primary flex items-center justify-center shrink-0">
                <Mic className="w-6 h-6" />
              </div>
              <div>
                <h2 className="font-heading text-xl font-semibold text-white">
                  {t.mic.preTitle}
                </h2>
                <p className="text-sm text-secondary-text mt-1 leading-relaxed">
                  {t.mic.preDesc}
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <button
                type="button"
                disabled={checking}
                onClick={handleRequestMic}
                className="flex-1 min-h-[48px] px-6 py-3 rounded-full bg-primary hover:bg-primary-bright text-on-primary text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all hover:shadow-[0_0_24px_rgba(199,255,50,0.4)] active:scale-[0.97] disabled:opacity-60 cursor-pointer"
              >
                <Mic className="w-4 h-4" />
                <span>{checking ? t.orbStates.connecting : t.mic.allowBtn}</span>
              </button>
              <button
                type="button"
                onClick={handleUseText}
                className="min-h-[48px] px-6 py-3 rounded-full bg-surface-2 hover:bg-white/10 border border-white/10 text-sm font-medium text-white inline-flex items-center justify-center gap-2 transition-transform active:scale-[0.97] cursor-pointer"
              >
                <Keyboard className="w-4 h-4 text-lavender" />
                <span>{t.mic.useTextBtn}</span>
              </button>
            </div>
          </>
        )}

        {micPermission === 'denied' && (
          <>
            <div className="flex items-start gap-3">
              <div className="w-12 h-12 rounded-full bg-emergency/15 border border-emergency/40 text-emergency flex items-center justify-center shrink-0">
                <MicOff className="w-6 h-6" />
              </div>
              <div>
                <h2 className="font-heading text-xl font-semibold text-white">
                  {t.mic.deniedTitle}
                </h2>
                <p className="text-sm text-secondary-text mt-1">{t.mic.deniedDesc}</p>
              </div>
            </div>

            <ol className="rounded-2xl bg-surface-2 border border-white/[0.08] p-4 flex flex-col gap-2.5 text-sm text-white list-decimal list-inside">
              {t.mic.deniedSteps.map((step) => (
                <li key={step} className="leading-relaxed text-secondary-text">
                  <span className="text-white">{step}</span>
                </li>
              ))}
            </ol>

            <div className="flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={handleUseText}
                className="flex-1 min-h-[48px] px-6 py-3 rounded-full bg-primary hover:bg-primary-bright text-on-primary text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all active:scale-[0.97] cursor-pointer"
              >
                <Keyboard className="w-4 h-4" />
                <span>{t.mic.switchToText}</span>
              </button>
              <button
                type="button"
                onClick={handleRequestMic}
                className="min-h-[48px] px-6 py-3 rounded-full bg-surface-2 hover:bg-white/10 border border-white/10 text-sm font-medium text-white cursor-pointer"
              >
                Retry
              </button>
            </div>
          </>
        )}

        {micPermission === 'not-found' && (
          <>
            <div className="flex items-start gap-3">
              <div className="w-12 h-12 rounded-full bg-emergency/15 border border-emergency/40 text-emergency flex items-center justify-center shrink-0">
                <VolumeX className="w-6 h-6" />
              </div>
              <div>
                <h2 className="font-heading text-xl font-semibold text-white">
                  {t.mic.notFoundTitle}
                </h2>
                <p className="text-sm text-secondary-text mt-1">{t.mic.notFoundDesc}</p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleUseText}
              className="w-full min-h-[48px] px-6 py-3 rounded-full bg-primary hover:bg-primary-bright text-on-primary text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all active:scale-[0.97] cursor-pointer"
            >
              <Keyboard className="w-4 h-4" />
              <span>{t.mic.switchToText}</span>
            </button>
          </>
        )}

        {micPermission === 'unsupported' && (
          <>
            <div className="flex items-start gap-3">
              <div className="w-12 h-12 rounded-full bg-lavender/15 border border-lavender/40 text-lavender flex items-center justify-center shrink-0">
                <AlertCircle className="w-6 h-6" />
              </div>
              <div>
                <h2 className="font-heading text-xl font-semibold text-white">
                  {t.mic.unsupportedTitle}
                </h2>
                <p className="text-sm text-secondary-text mt-1">{t.mic.unsupportedDesc}</p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleUseText}
              className="w-full min-h-[48px] px-6 py-3 rounded-full bg-primary hover:bg-primary-bright text-on-primary text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all active:scale-[0.97] cursor-pointer"
            >
              <Keyboard className="w-4 h-4" />
              <span>{t.mic.switchToText}</span>
            </button>
          </>
        )}
      </div>
    </ModalShell>
  );
}
