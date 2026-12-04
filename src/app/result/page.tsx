'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  History,
  Lock,
  MessageCircle,
  Plus,
} from 'lucide-react';
import { getDictionary } from '@/i18n';
import { useAwazStore } from '@/store/useAwazStore';
import { whatsappService } from '@/services';
import { isFirebaseBrowserConfigured } from '@/lib/firebaseClient';
import { getStatusBadgeClasses } from '@/lib/statusBadge';
import type { ComplaintStatusLabel } from '@/types/awaz';

export default function ResultPage() {
  const router = useRouter();

  const user = useAwazStore((s) => s.user);
  const authInitialized = useAwazStore((s) => s.authInitialized);
  const useMocks = useAwazStore((s) => s.useMocks);
  const language = useAwazStore((s) => s.language);
  const reduceMotion = useAwazStore((s) => s.reduceMotion);
  const latestResultRecord = useAwazStore((s) => s.latestResultRecord);
  const latestStatuses = useAwazStore((s) => s.latestStatuses);
  const lastWhatsappUrl = useAwazStore((s) => s.lastWhatsappUrl);
  const whatsappPopupBlocked = useAwazStore((s) => s.whatsappPopupBlocked);
  const setWhatsappPopupBlocked = useAwazStore((s) => s.setWhatsappPopupBlocked);
  const updateComplaintRecord = useAwazStore((s) => s.updateComplaintRecord);
  const clearFields = useAwazStore((s) => s.clearFields);
  const clearTranscript = useAwazStore((s) => s.clearTranscript);
  const addToast = useAwazStore((s) => s.addToast);

  const [copied, setCopied] = useState(false);
  const [refInput, setRefInput] = useState(latestResultRecord?.userReference || '');
  const [markingSent, setMarkingSent] = useState(false);
  const [savingRef, setSavingRef] = useState(false);
  const [inlineError, setInlineError] = useState<string | null>(null);

  const t = getDictionary(language);
  const guestBlocked = !useMocks && isFirebaseBrowserConfigured() && authInitialized && !user;

  if (guestBlocked) {
    return (
      <main className="w-[92%] max-w-md mx-auto py-14">
        <div className="rounded-[28px] bg-surface border border-white/[0.08] p-6 sm:p-8 flex flex-col items-center text-center gap-5">
          <div className="w-14 h-14 rounded-full bg-primary/15 border border-primary/35 text-primary flex items-center justify-center">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="font-heading text-2xl font-light text-white">{t.signin.title}</h1>
          <Link
            href="/signin"
            className="min-h-[48px] w-full px-6 py-3 rounded-full bg-primary text-on-primary text-sm font-semibold inline-flex items-center justify-center"
          >
            {t.nav.signIn}
          </Link>
        </div>
      </main>
    );
  }

  if (authInitialized && !latestResultRecord) {
    return (
      <main className="w-[92%] max-w-md mx-auto py-14">
        <div className="rounded-[28px] bg-surface border border-white/[0.08] p-6 sm:p-8 flex flex-col items-center text-center gap-5">
          <div className="w-14 h-14 rounded-full bg-lavender/15 border border-lavender/35 text-lavender flex items-center justify-center">
            <History className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-heading text-2xl font-light text-white">{t.result.emptyTitle}</h1>
            <p className="text-sm text-secondary-text mt-2 leading-relaxed">
              {t.result.emptyDesc}
            </p>
          </div>
          <div className="w-full flex flex-col gap-3">
            <Link
              href="/complaints"
              className="min-h-[48px] w-full px-6 py-3 rounded-full bg-surface-2 hover:bg-white/10 border border-white/10 text-sm font-medium text-white inline-flex items-center justify-center gap-2"
            >
              <History className="w-4 h-4 text-soft-pink" />
              <span>{t.result.viewComplaintsBtn}</span>
            </Link>
            <Link
              href="/voice"
              className="min-h-[48px] w-full px-6 py-3 rounded-full bg-primary hover:bg-primary-bright text-on-primary text-sm font-semibold inline-flex items-center justify-center gap-2"
            >
              <Plus className="w-4 h-4" />
              <span>{t.result.newComplaintBtn}</span>
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const statusesToShow: ComplaintStatusLabel[] =
    latestStatuses.length > 0
      ? latestStatuses
      : latestResultRecord?.statuses ?? ['Draft created'];

  const reportText = latestResultRecord?.reportText || '';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(reportText);
      setCopied(true);
      addToast({ type: 'success', title: t.result.copied });
      setTimeout(() => setCopied(false), 2000);
    } catch {
      addToast({ type: 'error', title: 'Clipboard unavailable' });
    }
  };

  const handleMarkUserSent = async () => {
    if (!latestResultRecord || markingSent) return;
    if (statusesToShow.includes('User says sent')) return;
    setInlineError(null);
    setMarkingSent(true);
    try {
      const nextStatuses: ComplaintStatusLabel[] = [...statusesToShow, 'User says sent'];
      await updateComplaintRecord(latestResultRecord.id, {
        status: 'User says sent',
        statuses: nextStatuses,
      });
      addToast({ type: 'info', title: 'User says sent' });
    } catch (err) {
      setInlineError(
        err instanceof Error ? err.message : 'Could not update complaint status right now.'
      );
    } finally {
      setMarkingSent(false);
    }
  };

  const handleSaveRef = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = refInput.trim();
    if (!cleaned || !latestResultRecord || savingRef) return;
    setInlineError(null);
    setSavingRef(true);
    try {
      const nextStatuses: ComplaintStatusLabel[] = statusesToShow.includes(
        'Reference number added'
      )
        ? statusesToShow
        : [...statusesToShow, 'Reference number added'];
      await updateComplaintRecord(latestResultRecord.id, {
        userReference: cleaned,
        status: 'Reference number added',
        statuses: nextStatuses,
      });
      addToast({ type: 'success', title: 'Reference number added' });
    } catch (err) {
      setInlineError(
        err instanceof Error ? err.message : 'Could not save reference number right now.'
      );
    } finally {
      setSavingRef(false);
    }
  };

  const handleNewComplaint = () => {
    clearFields();
    clearTranscript();
    setWhatsappPopupBlocked(false);
    router.push('/voice');
  };

  const whatsappUrl =
    lastWhatsappUrl ||
    whatsappService.buildClickToChatUrl({
      channelId: 'ke_whatsapp',
      text: reportText,
    });

  const hasWhatsApp =
    latestResultRecord?.channelChoice === 'whatsapp' ||
    latestResultRecord?.channelChoice === 'both' ||
    statusesToShow.includes('WhatsApp opened');

  return (
    <main className="w-[92%] max-w-3xl mx-auto py-8 sm:py-14 flex flex-col gap-8">
      {/* Animated Success Tick */}
      <div className="flex flex-col items-center text-center gap-4">
        <div className="w-20 h-20 rounded-full bg-primary/15 border border-primary/40 flex items-center justify-center shadow-[0_0_40px_rgba(199,255,50,0.2)]">
          <svg
            className="w-10 h-10 text-primary"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
          >
            <motion.path
              d="M5 13l4 4L19 7"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              initial={{ pathLength: reduceMotion ? 1 : 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: reduceMotion ? 0.1 : 0.55, ease: 'easeOut' }}
            />
          </svg>
        </div>

        <div>
          <h1 className="font-heading text-3xl sm:text-4xl font-light text-white">
            {t.result.title}
          </h1>
          <p className="text-sm sm:text-base text-secondary-text mt-1">
            {t.result.subtitle}
          </p>
        </div>
      </div>

      {whatsappPopupBlocked && hasWhatsApp && (
        <div
          role="alert"
          className="rounded-2xl bg-primary/10 border border-primary/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm text-white"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-primary shrink-0 mt-0.5" />
            <span>{t.result.popupBlockedBanner}</span>
          </div>
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setWhatsappPopupBlocked(false)}
            className="min-h-[44px] px-4 py-2 rounded-full bg-primary text-on-primary text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0"
          >
            <MessageCircle className="w-4 h-4" />
            <span>{t.result.openWhatsappAgain}</span>
          </a>
        </div>
      )}

      {inlineError && (
        <div
          role="alert"
          className="rounded-2xl bg-emergency/10 border border-emergency/45 p-4 flex items-center gap-3 text-sm text-white"
        >
          <AlertCircle className="w-5 h-5 text-emergency shrink-0" />
          <span>{inlineError}</span>
        </div>
      )}

      {/* Truthful Status Chips */}
      <section className="rounded-[24px] bg-surface border border-white/[0.08] p-6 flex flex-col gap-4">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-secondary-text">
          {t.result.statusTitle}
        </h2>
        <div className="flex flex-wrap gap-2.5">
          {statusesToShow.map((status) => (
            <span
              key={status}
              className={`animate-page-enter inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs sm:text-sm font-medium border ${getStatusBadgeClasses(
                status,
                true
              )}`}
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{status}</span>
            </span>
          ))}
        </div>

        {/* Actions for Copy & WhatsApp */}
        <div className="flex flex-wrap gap-3 pt-2">
          <button
            type="button"
            onClick={handleCopy}
            className="min-h-[48px] px-5 py-2.5 rounded-full bg-surface-2 hover:bg-white/10 border border-white/10 text-sm font-medium text-white inline-flex items-center gap-2 cursor-pointer"
          >
            {copied ? (
              <Check className="w-4 h-4 text-primary" />
            ) : (
              <Copy className="w-4 h-4 text-lavender" />
            )}
            <span>{copied ? t.result.copied : t.result.copyReport}</span>
          </button>

          {hasWhatsApp && (
            <>
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setWhatsappPopupBlocked(false)}
                className="min-h-[48px] px-5 py-2.5 rounded-full bg-primary/15 hover:bg-primary/25 border border-primary/40 text-sm font-medium text-primary inline-flex items-center gap-2"
              >
                <MessageCircle className="w-4 h-4" />
                <span>{t.result.openWhatsappAgain}</span>
              </a>

              {!statusesToShow.includes('User says sent') && latestResultRecord && (
                <button
                  type="button"
                  disabled={markingSent}
                  onClick={handleMarkUserSent}
                  className="min-h-[48px] px-5 py-2.5 rounded-full bg-surface-2 hover:bg-white/10 border border-white/10 text-sm font-medium text-white cursor-pointer disabled:opacity-60"
                >
                  {markingSent ? t.orbStates.connecting : t.result.userSaysSentBtn}
                </button>
              )}
            </>
          )}
        </div>
      </section>

      {/* User-Provided Reference Number */}
      <section className="rounded-[24px] bg-surface border border-white/[0.08] p-6 flex flex-col gap-3">
        <div>
          <label
            htmlFor="user-ref-input"
            className="font-heading text-base font-semibold text-white block"
          >
            {t.result.refLabel}
          </label>
          <p className="text-xs text-secondary-text mt-1">{t.result.refHelper}</p>
        </div>

        <form onSubmit={handleSaveRef} className="flex flex-col sm:flex-row gap-3 pt-1">
          <input
            id="user-ref-input"
            type="text"
            value={refInput}
            onChange={(e) => setRefInput(e.target.value)}
            placeholder={t.result.refPlaceholder}
            className="flex-1 min-h-[48px] rounded-full bg-surface-2 border border-white/10 px-5 text-sm text-white placeholder:text-secondary-text focus:outline-2 focus:outline-primary"
          />
          <button
            type="submit"
            disabled={!refInput.trim() || !latestResultRecord || savingRef}
            className="min-h-[48px] px-6 py-3 rounded-full bg-lavender hover:opacity-90 text-on-lavender text-sm font-semibold disabled:opacity-40 cursor-pointer"
          >
            {savingRef ? t.orbStates.connecting : t.result.saveRefBtn}
          </button>
        </form>
      </section>

      {/* Bottom Navigation CTAs */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Link
          href="/complaints"
          className="min-h-[48px] flex-1 sm:flex-initial px-6 py-3 rounded-full bg-surface hover:bg-surface-2 border border-white/10 text-sm font-medium text-white inline-flex items-center justify-center gap-2"
        >
          <History className="w-4 h-4 text-soft-pink" />
          <span>{t.result.viewComplaintsBtn}</span>
        </Link>

        <button
          type="button"
          onClick={handleNewComplaint}
          className="min-h-[48px] flex-1 sm:flex-initial px-7 py-3 rounded-full bg-primary hover:bg-primary-bright text-on-primary text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all hover:shadow-[0_0_24px_rgba(199,255,50,0.4)] cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{t.result.newComplaintBtn}</span>
        </button>
      </div>
    </main>
  );
}
