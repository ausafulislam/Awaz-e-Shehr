'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, CheckCircle2, Mic, ShieldCheck } from 'lucide-react';
import { getDictionary } from '@/i18n';
import {
  getFirebaseConfigErrorMessage,
  isFirebaseBrowserConfigured,
  isUseMocksEnabled,
} from '@/lib/firebaseClient';
import { apiFetch } from '@/services/apiClient';
import { useAwazStore } from '@/store/useAwazStore';
import { ModalShell } from '@/components/ui/ModalShell';

export function ConsentModal() {
  const router = useRouter();
  const language = useAwazStore((s) => s.language);
  const user = useAwazStore((s) => s.user);
  const consentModalOpen = useAwazStore((s) => s.consentModalOpen);
  const setConsentModalOpen = useAwazStore((s) => s.setConsentModalOpen);
  const setConsentAccepted = useAwazStore((s) => s.setConsentAccepted);
  const saveTranscriptOptIn = useAwazStore((s) => s.saveTranscriptOptIn);
  const setSaveTranscriptOptIn = useAwazStore((s) => s.setSaveTranscriptOptIn);
  const setMicModalOpen = useAwazStore((s) => s.setMicModalOpen);
  const textMode = useAwazStore((s) => s.textMode);

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const t = getDictionary(language);

  const handleAgree = async () => {
    setErrorMsg(null);
    const mocksEnabled = isUseMocksEnabled();

    if (!mocksEnabled) {
      if (!isFirebaseBrowserConfigured()) {
        setErrorMsg(getFirebaseConfigErrorMessage() || 'Firebase is not configured.');
        return;
      }
      if (user) {
        setSaving(true);
        try {
          await apiFetch('/api/consents', {
            method: 'POST',
            body: JSON.stringify({
              type: 'voice_and_data_intake',
              version: '2026-01',
              saveTranscriptOptIn,
            }),
          });
        } catch (err) {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : 'Could not save your consent preference. Please retry.'
          );
          setSaving(false);
          return;
        } finally {
          setSaving(false);
        }
      }
    }

    setConsentAccepted(true);
    setConsentModalOpen(false);
    if (textMode) {
      router.push('/voice');
    } else {
      setMicModalOpen(true);
    }
  };

  return (
    <ModalShell
      open={consentModalOpen}
      onClose={() => !saving && setConsentModalOpen(false)}
      ariaLabel={t.consent.title}
    >
      <div className="flex flex-col gap-5">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-full bg-primary/15 border border-primary/30 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5 text-primary" />
          </div>
          <div>
            <h2 className="font-heading text-xl font-semibold text-white">
              {t.consent.title}
            </h2>
            <p className="text-sm text-secondary-text mt-1">{t.consent.subtitle}</p>
          </div>
        </div>

        <ul className="flex flex-col gap-3">
          {t.consent.points.map((pt) => (
            <li
              key={pt.title}
              className="rounded-2xl bg-surface-2 border border-white/[0.08] p-4 flex items-start gap-3"
            >
              <CheckCircle2 className="w-5 h-5 text-primary shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-white">{pt.title}</p>
                <p className="text-xs text-secondary-text mt-1 leading-relaxed">
                  {pt.desc}
                </p>
              </div>
            </li>
          ))}
        </ul>

        {/* Optional Opt-in Transcript Storage (default OFF) */}
        <label className="rounded-2xl bg-surface-2 border border-white/[0.08] p-4 flex items-start gap-3 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={saveTranscriptOptIn}
            onChange={(e) => setSaveTranscriptOptIn(e.target.checked)}
            className="w-5 h-5 mt-0.5 rounded accent-[#C7FF32] cursor-pointer shrink-0"
          />
          <div>
            <span className="text-sm font-medium text-white block">
              {t.consent.saveTranscriptLabel}
            </span>
            <span className="text-xs text-secondary-text mt-0.5 block leading-relaxed">
              {t.consent.saveTranscriptDesc}
            </span>
          </div>
        </label>

        {errorMsg && (
          <div
            role="alert"
            className="rounded-2xl bg-emergency/10 border border-emergency/40 p-3 flex items-center gap-2.5 text-xs text-white"
          >
            <AlertCircle className="w-4 h-4 text-emergency shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-3 pt-2">
          <button
            type="button"
            disabled={saving}
            onClick={() => setConsentModalOpen(false)}
            className="min-h-[48px] px-6 py-3 rounded-full bg-surface-2 hover:bg-white/10 border border-white/10 text-sm font-medium text-white transition-transform active:scale-[0.97] cursor-pointer disabled:opacity-50"
          >
            {t.consent.cancel}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleAgree}
            className="min-h-[48px] px-6 py-3 rounded-full bg-primary hover:bg-primary-bright text-on-primary text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all hover:shadow-[0_0_24px_rgba(199,255,50,0.4)] active:scale-[0.97] cursor-pointer disabled:opacity-60"
          >
            <Mic className="w-4 h-4" />
            <span>{saving ? t.orbStates.connecting : t.consent.agree}</span>
          </button>
        </div>
      </div>
    </ModalShell>
  );
}
