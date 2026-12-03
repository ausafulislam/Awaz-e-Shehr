'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  CheckCircle2,
  Globe,
  Info,
  LogOut,
  Mail,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { getDictionary } from '@/i18n';
import { useAwazStore } from '@/store/useAwazStore';
import { ModalShell } from '@/components/ui/ModalShell';

export default function SettingsPage() {
  const router = useRouter();

  const language = useAwazStore((s) => s.language);
  const setLanguage = useAwazStore((s) => s.setLanguage);
  const reduceMotion = useAwazStore((s) => s.reduceMotion);
  const setReduceMotion = useAwazStore((s) => s.setReduceMotion);
  const user = useAwazStore((s) => s.user);
  const signInDemo = useAwazStore((s) => s.signInDemo);
  const disconnectGmail = useAwazStore((s) => s.disconnectGmail);
  const connectGmail = useAwazStore((s) => s.connectGmail);
  const signOut = useAwazStore((s) => s.signOut);
  const deleteAllUserData = useAwazStore((s) => s.deleteAllUserData);
  const addToast = useAwazStore((s) => s.addToast);

  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const t = getDictionary(language);

  return (
    <main className="w-[92%] max-w-5xl mx-auto py-6 sm:py-10 flex flex-col gap-6">
      <h1 className="font-heading text-3xl sm:text-4xl font-light text-white">
        {t.settings.title}
      </h1>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Language & RTL */}
        <section className="rounded-[24px] bg-surface border border-white/[0.08] p-6 flex flex-col gap-4">
          <div className="flex items-center gap-3">
            <Globe className="w-5 h-5 text-primary" />
            <h2 className="font-heading text-lg font-semibold text-white">
              {t.settings.languageTitle}
            </h2>
          </div>

          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={() => setLanguage('en')}
              className={`min-h-[48px] w-full px-4 py-3 rounded-2xl border flex items-center justify-between text-sm font-medium cursor-pointer ${
                language === 'en'
                  ? 'bg-primary/15 border-primary text-white'
                  : 'bg-surface-2 border-white/[0.08] text-secondary-text hover:text-white'
              }`}
            >
              <span>{t.settings.englishLabel}</span>
              {language === 'en' && <CheckCircle2 className="w-4 h-4 text-primary" />}
            </button>

            <button
              type="button"
              onClick={() => setLanguage('ur')}
              className={`min-h-[48px] w-full px-4 py-3 rounded-2xl border flex items-center justify-between text-sm font-medium cursor-pointer ${
                language === 'ur'
                  ? 'bg-primary/15 border-primary text-white'
                  : 'bg-surface-2 border-white/[0.08] text-secondary-text hover:text-white'
              }`}
            >
              <span>{t.settings.urduLabel}</span>
              {language === 'ur' && <CheckCircle2 className="w-4 h-4 text-primary" />}
            </button>
          </div>
        </section>

        {/* Accessibility & Reduce Motion */}
        <section className="rounded-[24px] bg-surface border border-white/[0.08] p-6 flex flex-col justify-between gap-4">
          <div className="flex items-center gap-3">
            <Sparkles className="w-5 h-5 text-lavender" />
            <h2 className="font-heading text-lg font-semibold text-white">
              {t.settings.accessibilityTitle}
            </h2>
          </div>

          <label className="rounded-2xl bg-surface-2 border border-white/[0.08] p-4 flex items-center justify-between gap-4 cursor-pointer">
            <div>
              <p className="text-sm font-medium text-white">
                {t.settings.reduceMotionLabel}
              </p>
              <p className="text-xs text-secondary-text mt-0.5">
                {t.settings.reduceMotionDesc}
              </p>
            </div>
            <input
              type="checkbox"
              checked={reduceMotion}
              onChange={(e) => setReduceMotion(e.target.checked)}
              className="w-5 h-5 accent-[#C7FF32] cursor-pointer shrink-0"
            />
          </label>
        </section>

        {/* Google & Gmail Connection */}
        <section className="rounded-[24px] bg-surface border border-white/[0.08] p-6 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Mail className="w-5 h-5 text-soft-pink" />
              <h2 className="font-heading text-lg font-semibold text-white">
                {t.settings.googleTitle}
              </h2>
            </div>
            <span
              className={`px-3 py-1 rounded-full text-xs font-medium ${
                user?.gmailConnected
                  ? 'bg-primary/15 text-primary'
                  : 'bg-surface-2 text-secondary-text'
              }`}
            >
              {user?.gmailConnected
                ? t.settings.googleConnected
                : t.settings.googleDisconnected}
            </span>
          </div>

          {user ? (
            <div className="rounded-2xl bg-surface-2 border border-white/[0.08] p-4 flex flex-col gap-3">
              <div>
                <p className="text-sm font-medium text-white">{user.displayName}</p>
                <p className="text-xs text-secondary-text">{user.email}</p>
                <p className="text-xs text-secondary-text mt-1">
                  {t.settings.gmailScopeLabel}
                </p>
              </div>
              {user.gmailConnected ? (
                <button
                  type="button"
                  onClick={async () => {
                    await disconnectGmail();
                    addToast({ type: 'info', title: 'Gmail disconnected' });
                  }}
                  className="min-h-[44px] w-full px-4 py-2 rounded-full bg-surface border border-white/10 text-xs font-medium text-emergency hover:bg-emergency/10 cursor-pointer"
                >
                  {t.settings.disconnectBtn}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={async () => {
                    await connectGmail();
                    addToast({ type: 'success', title: 'Gmail connected' });
                  }}
                  className="min-h-[44px] w-full px-4 py-2 rounded-full bg-primary text-on-primary text-xs font-semibold cursor-pointer"
                >
                  {t.settings.connectBtn}
                </button>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={async () => {
                const profile = await signInDemo();
                addToast({ type: 'success', title: `Signed in as ${profile.displayName}` });
              }}
              className="min-h-[48px] w-full px-5 py-3 rounded-full bg-primary text-on-primary text-sm font-semibold cursor-pointer"
            >
              {t.settings.connectBtn}
            </button>
          )}
        </section>

        {/* Demo Mode Explanation */}
        <section className="rounded-[24px] bg-surface border border-white/[0.08] p-6 flex flex-col gap-3">
          <div className="flex items-center gap-3">
            <Info className="w-5 h-5 text-primary" />
            <h2 className="font-heading text-lg font-semibold text-white">
              {t.settings.demoModeTitle}
            </h2>
          </div>
          <p className="text-sm text-secondary-text leading-relaxed">
            {t.settings.demoModeDesc}
          </p>
        </section>

        {/* Data & Sign Out */}
        <section className="md:col-span-2 rounded-[24px] bg-surface border border-white/[0.08] p-6 flex flex-wrap items-center justify-between gap-4">
          <h2 className="font-heading text-lg font-semibold text-white">
            {t.settings.dataTitle}
          </h2>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setConfirmDeleteOpen(true)}
              className="min-h-[48px] px-5 py-2.5 rounded-full bg-emergency/15 hover:bg-emergency/25 border border-emergency/40 text-emergency text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>{t.settings.deleteAllBtn}</span>
            </button>

            {user && (
              <button
                type="button"
                onClick={async () => {
                  await signOut();
                  addToast({ type: 'info', title: 'Signed out' });
                  router.push('/');
                }}
                className="min-h-[48px] px-5 py-2.5 rounded-full bg-surface-2 hover:bg-white/10 border border-white/10 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>{t.settings.signOutBtn}</span>
              </button>
            )}
          </div>
        </section>
      </div>

      <ModalShell
        open={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        ariaLabel={t.settings.deleteAllBtn}
        maxWidthClass="max-w-md"
      >
        <div className="flex flex-col gap-5">
          <div>
            <h2 className="font-heading text-xl font-semibold text-white">
              {t.settings.deleteAllBtn}?
            </h2>
            <p className="text-sm text-secondary-text mt-1">{t.help.deleteDataDesc}</p>
          </div>
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setConfirmDeleteOpen(false)}
              className="min-h-[44px] px-5 py-2.5 rounded-full bg-surface-2 text-sm text-white cursor-pointer"
            >
              {t.complaints.cancel}
            </button>
            <button
              type="button"
              onClick={async () => {
                await deleteAllUserData();
                setConfirmDeleteOpen(false);
                addToast({ type: 'success', title: 'All saved data deleted' });
              }}
              className="min-h-[44px] px-6 py-2.5 rounded-full bg-emergency text-on-emergency text-sm font-semibold cursor-pointer"
            >
              {t.complaints.confirmDelete}
            </button>
          </div>
        </div>
      </ModalShell>
    </main>
  );
}
