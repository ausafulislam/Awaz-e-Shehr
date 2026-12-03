'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  Check,
  CheckCircle2,
  Copy,
  History,
  MessageCircle,
  Plus,
} from 'lucide-react';
import { getDictionary } from '@/i18n';
import { useAwazStore } from '@/store/useAwazStore';
import { whatsappService } from '@/services';
import type { ComplaintStatusLabel } from '@/types/awaz';

export default function ResultPage() {
  const router = useRouter();

  const language = useAwazStore((s) => s.language);
  const reduceMotion = useAwazStore((s) => s.reduceMotion);
  const latestResultRecord = useAwazStore((s) => s.latestResultRecord);
  const latestStatuses = useAwazStore((s) => s.latestStatuses);
  const updateComplaintRecord = useAwazStore((s) => s.updateComplaintRecord);
  const clearFields = useAwazStore((s) => s.clearFields);
  const clearTranscript = useAwazStore((s) => s.clearTranscript);
  const addToast = useAwazStore((s) => s.addToast);

  const [copied, setCopied] = useState(false);
  const [refInput, setRefInput] = useState(latestResultRecord?.userReference || '');

  const t = getDictionary(language);

  const statusesToShow: ComplaintStatusLabel[] =
    latestStatuses.length > 0
      ? latestStatuses
      : latestResultRecord?.statuses ?? ['Draft created'];

  const reportText =
    latestResultRecord?.reportText ||
    'Category: Power outage\nArea: Not provided\nSummary: Prepared via Awaz-e-Shehr.';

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
    if (!latestResultRecord) return;
    if (statusesToShow.includes('User says sent')) return;
    const nextStatuses: ComplaintStatusLabel[] = [...statusesToShow, 'User says sent'];
    await updateComplaintRecord(latestResultRecord.id, {
      status: 'User says sent',
      statuses: nextStatuses,
    });
    addToast({ type: 'info', title: 'User says sent' });
  };

  const handleSaveRef = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = refInput.trim();
    if (!cleaned || !latestResultRecord) return;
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
  };

  const handleNewComplaint = () => {
    clearFields();
    clearTranscript();
    router.push('/voice');
  };

  const whatsappUrl = whatsappService.buildClickToChatUrl({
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

      {/* Truthful Status Chips */}
      <section className="rounded-[24px] bg-surface border border-white/[0.08] p-6 flex flex-col gap-4">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-secondary-text">
          {t.result.statusTitle}
        </h2>
        <div className="flex flex-wrap gap-2.5">
          {statusesToShow.map((status) => (
            <span
              key={status}
              className={`animate-page-enter inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs sm:text-sm font-medium border ${
                status === 'Email sent from your Gmail' || status === 'Reference number added'
                  ? 'bg-primary/15 border-primary/40 text-primary'
                  : status === 'WhatsApp opened' || status === 'Draft saved in your Gmail'
                  ? 'bg-lavender/15 border-lavender/40 text-lavender'
                  : 'bg-surface-2 border-white/10 text-white'
              }`}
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
            {copied ? <Check className="w-4 h-4 text-primary" /> : <Copy className="w-4 h-4 text-lavender" />}
            <span>{copied ? t.result.copied : t.result.copyReport}</span>
          </button>

          {hasWhatsApp && (
            <>
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[48px] px-5 py-2.5 rounded-full bg-primary/15 hover:bg-primary/25 border border-primary/40 text-sm font-medium text-primary inline-flex items-center gap-2"
              >
                <MessageCircle className="w-4 h-4" />
                <span>{t.result.openWhatsappAgain}</span>
              </a>

              {!statusesToShow.includes('User says sent') && latestResultRecord && (
                <button
                  type="button"
                  onClick={handleMarkUserSent}
                  className="min-h-[48px] px-5 py-2.5 rounded-full bg-surface-2 hover:bg-white/10 border border-white/10 text-sm font-medium text-white cursor-pointer"
                >
                  {t.result.userSaysSentBtn}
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
            disabled={!refInput.trim() || !latestResultRecord}
            className="min-h-[48px] px-6 py-3 rounded-full bg-lavender hover:opacity-90 text-on-lavender text-sm font-semibold disabled:opacity-40 cursor-pointer"
          >
            {t.result.saveRefBtn}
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
