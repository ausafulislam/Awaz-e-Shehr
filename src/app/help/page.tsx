'use client';

import React, { useState } from 'react';
import { AlertCircle, HelpCircle, Lock, ShieldAlert, Trash2 } from 'lucide-react';
import { getDictionary } from '@/i18n';
import { useAwazStore } from '@/store/useAwazStore';
import { ModalShell } from '@/components/ui/ModalShell';

export default function HelpPrivacyPage() {
  const language = useAwazStore((s) => s.language);
  const deleteAllUserData = useAwazStore((s) => s.deleteAllUserData);
  const addToast = useAwazStore((s) => s.addToast);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const t = getDictionary(language);

  const handleDeleteAll = async () => {
    setErrorMsg(null);
    setDeleting(true);
    try {
      await deleteAllUserData();
      setConfirmOpen(false);
      addToast({
        type: 'success',
        title: 'All saved data deleted',
        description: 'Your complaints, consents, and session draft fields have been cleared.',
      });
    } catch (err) {
      setConfirmOpen(false);
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Could not delete your data right now. Please try again.'
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <main className="w-[92%] max-w-5xl mx-auto py-6 sm:py-10 flex flex-col gap-6">
      <div>
        <h1 className="font-heading text-3xl sm:text-4xl font-light text-white">
          {t.help.title}
        </h1>
        <p className="text-sm sm:text-base text-secondary-text mt-1">
          {t.help.subtitle}
        </p>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-2xl bg-emergency/10 border border-emergency/45 p-4 flex items-center gap-3 text-sm text-white"
        >
          <AlertCircle className="w-5 h-5 text-emergency shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <section className="rounded-[24px] bg-surface border border-white/[0.08] p-6 flex flex-col gap-4">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-full bg-primary/15 text-primary flex items-center justify-center shrink-0">
              <HelpCircle className="w-5 h-5" />
            </span>
            <h2 className="font-heading text-lg font-semibold text-white">
              {t.help.howItWorksTitle}
            </h2>
          </div>
          <ul className="flex flex-col gap-2.5 text-sm text-secondary-text">
            {t.help.howItWorksItems.map((item) => (
              <li key={item} className="leading-relaxed">
                • {item}
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-[24px] bg-surface border border-white/[0.08] p-6 flex flex-col gap-4">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-full bg-emergency/15 text-emergency flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </span>
            <h2 className="font-heading text-lg font-semibold text-white">
              {t.help.limitsTitle}
            </h2>
          </div>
          <ul className="flex flex-col gap-2.5 text-sm text-secondary-text">
            {t.help.limitsItems.map((item) => (
              <li key={item} className="leading-relaxed">
                • {item}
              </li>
            ))}
          </ul>
        </section>

        <section className="md:col-span-2 rounded-[24px] bg-surface border border-white/[0.08] p-6 flex flex-col gap-4">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-full bg-lavender/15 text-lavender flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5" />
            </span>
            <h2 className="font-heading text-lg font-semibold text-white">
              {t.help.dataUseTitle}
            </h2>
          </div>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm text-secondary-text">
            {t.help.dataUseItems.map((item) => (
              <li
                key={item}
                className="rounded-2xl bg-surface-2 border border-white/[0.06] p-4 leading-relaxed text-white/90"
              >
                {item}
              </li>
            ))}
          </ul>
        </section>
      </div>

      {/* Delete My Data Card */}
      <section className="rounded-[24px] bg-surface border border-emergency/35 p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0 flex-1">
          <h2 className="font-heading text-lg font-semibold text-white">
            {t.help.deleteDataBtn}
          </h2>
          <p className="text-sm text-secondary-text mt-0.5">{t.help.deleteDataDesc}</p>
        </div>
        <button
          type="button"
          disabled={deleting}
          onClick={() => setConfirmOpen(true)}
          className="min-h-[48px] px-6 py-3 rounded-full bg-emergency hover:bg-emergency/90 text-on-emergency text-sm font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
        >
          <Trash2 className="w-4 h-4" />
          <span>{t.help.deleteDataBtn}</span>
        </button>
      </section>

      <ModalShell
        open={confirmOpen}
        onClose={() => !deleting && setConfirmOpen(false)}
        ariaLabel={t.help.deleteDataBtn}
        maxWidthClass="max-w-md"
      >
        <div className="flex flex-col gap-5">
          <div>
            <h2 className="font-heading text-xl font-semibold text-white">
              {t.help.deleteDataBtn}?
            </h2>
            <p className="text-sm text-secondary-text mt-1">{t.help.deleteDataDesc}</p>
          </div>
          <div className="flex justify-end gap-3">
            <button
              type="button"
              disabled={deleting}
              onClick={() => setConfirmOpen(false)}
              className="min-h-[44px] px-5 py-2.5 rounded-full bg-surface-2 text-sm text-white cursor-pointer disabled:opacity-50"
            >
              {t.complaints.cancel}
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={handleDeleteAll}
              className="min-h-[44px] px-6 py-2.5 rounded-full bg-emergency text-on-emergency text-sm font-semibold cursor-pointer disabled:opacity-60"
            >
              {deleting ? t.orbStates.connecting : t.complaints.confirmDelete}
            </button>
          </div>
        </div>
      </ModalShell>
    </main>
  );
}
