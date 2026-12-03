'use client';

import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  Bolt,
  Check,
  Edit3,
  Mail,
  MessageCircle,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { getDictionary } from '@/i18n';
import { useAwazStore } from '@/store/useAwazStore';
import {
  agentService,
  directoryService,
  gmailService,
  whatsappService,
} from '@/services';
import { ModalShell } from '@/components/ui/ModalShell';
import { maskConsumerNumber } from '@/lib/hazard';
import type {
  ChannelChoice,
  ComplaintCategory,
  ComplaintStatusLabel,
  ImpactLevel,
} from '@/types/awaz';

const CATEGORIES: ComplaintCategory[] = [
  'power_outage',
  'voltage_problem',
  'transformer_feeder',
  'broken_wire',
  'meter_complaint',
  'billing_complaint',
  'connection_inquiry',
];

const IMPACTS: ImpactLevel[] = ['single_home', 'multiple_homes', 'whole_street', 'unknown'];

export default function ReviewApprovePage() {
  const router = useRouter();

  const language = useAwazStore((s) => s.language);
  const user = useAwazStore((s) => s.user);
  const fields = useAwazStore((s) => s.fields);
  const updateFields = useAwazStore((s) => s.updateFields);
  const channelChoice = useAwazStore((s) => s.channelChoice);
  const setChannelChoice = useAwazStore((s) => s.setChannelChoice);
  const saveNewComplaint = useAwazStore((s) => s.saveNewComplaint);
  const addToast = useAwazStore((s) => s.addToast);

  const t = getDictionary(language);

  // If user enters /review directly without prior conversation, prefill realistic fallback fields or allow editing
  const effectiveCategory: ComplaintCategory = fields.category ?? 'power_outage';
  const confidencePct = Math.round((fields.categoryConfidence ?? 0.94) * 100);

  const composed = useMemo(
    () =>
      agentService.composeReport(
        {
          ...fields,
          category: effectiveCategory,
        },
        language
      ),
    [fields, effectiveCategory, language]
  );

  const [editingFields, setEditingFields] = useState(false);
  const [previewTab, setPreviewTab] = useState<'email' | 'whatsapp'>(
    channelChoice === 'whatsapp' ? 'whatsapp' : 'email'
  );
  const [editedSubject, setEditedSubject] = useState<string | null>(null);
  const [editedBody, setEditedBody] = useState<string | null>(null);
  const [editedWhatsapp, setEditedWhatsapp] = useState<string | null>(null);
  const [summaryConfirmed, setSummaryConfirmed] = useState(false);
  const [confirmModalOpen, setConfirmModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const emailSubject = editedSubject ?? composed.emailSubject;
  const emailBody = editedBody ?? composed.emailBody;
  const whatsappText = editedWhatsapp ?? composed.whatsappText;

  const emailLabel = directoryService.getChannelLabel('ke_email', language);
  const whatsappLabel = directoryService.getChannelLabel('ke_whatsapp', language);

  const destinationSummary =
    channelChoice === 'email'
      ? emailLabel
      : channelChoice === 'whatsapp'
      ? whatsappLabel
      : `${emailLabel} & ${whatsappLabel}`;

  const handleSaveDraftOnly = async () => {
    setSubmitting(true);
    try {
      const statuses: ComplaintStatusLabel[] = ['Draft created'];
      let finalStatus: ComplaintStatusLabel = 'Draft created';

      if ((channelChoice === 'email' || channelChoice === 'both') && (!user || user.gmailConnected)) {
        const draftRes = await gmailService.createDraft({
          channelId: 'ke_email',
          subject: emailSubject,
          body: emailBody,
        });
        statuses.push(draftRes.status);
        finalStatus = draftRes.status;
      }

      await saveNewComplaint({
        category: effectiveCategory,
        categoryConfidence: fields.categoryConfidence ?? 0.94,
        area: fields.area || t.voice.notProvided,
        startedAt: fields.startedAt || t.voice.notProvided,
        impact: fields.impact ?? 'unknown',
        consumerRefMasked: maskConsumerNumber(fields.consumerNumber),
        hazardFlag: fields.hazardDetected,
        summary:
          fields.summary ||
          `${t.voice.categories[effectiveCategory]} — ${fields.area || t.voice.notProvided}`,
        reportText: channelChoice === 'whatsapp' ? whatsappText : emailBody,
        emailSubject,
        channelChoice,
        channelIds:
          channelChoice === 'email'
            ? ['ke_email']
            : channelChoice === 'whatsapp'
            ? ['ke_whatsapp']
            : ['ke_email', 'ke_whatsapp'],
        status: finalStatus,
        statuses,
      });

      addToast({ type: 'success', title: finalStatus });
      router.push('/result');
    } finally {
      setSubmitting(false);
    }
  };

  const handleApprovedSend = async () => {
    setSubmitting(true);
    try {
      const approvalToken = `approved-${Date.now().toString(36)}`;
      const statuses: ComplaintStatusLabel[] = ['Draft created'];
      let gmailMessageId: string | undefined;

      if (channelChoice === 'email' || channelChoice === 'both') {
        if (user && !user.gmailConnected) {
          addToast({
            type: 'warning',
            title: 'Gmail is disconnected',
            description: 'Connect Gmail in Settings or use WhatsApp / Copy Report.',
          });
        } else {
          const emailRes = await gmailService.sendEmail({
            channelId: 'ke_email',
            subject: emailSubject,
            body: emailBody,
            approvalToken,
          });
          gmailMessageId = emailRes.messageId;
          statuses.push(emailRes.status);
        }
      }

      if (channelChoice === 'whatsapp' || channelChoice === 'both') {
        const waRes = await whatsappService.openWhatsApp({
          channelId: 'ke_whatsapp',
          text: whatsappText,
        });
        statuses.push(waRes.status);
        // Open wa.me link cleanly via anchor click simulation or link in result
        if (typeof window !== 'undefined') {
          const link = document.createElement('a');
          link.href = waRes.url;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          link.click();
        }
      }

      const finalStatus = statuses[statuses.length - 1];

      await saveNewComplaint({
        category: effectiveCategory,
        categoryConfidence: fields.categoryConfidence ?? 0.94,
        area: fields.area || t.voice.notProvided,
        startedAt: fields.startedAt || t.voice.notProvided,
        impact: fields.impact ?? 'unknown',
        consumerRefMasked: maskConsumerNumber(fields.consumerNumber),
        hazardFlag: fields.hazardDetected,
        summary:
          fields.summary ||
          `${t.voice.categories[effectiveCategory]} — ${fields.area || t.voice.notProvided}`,
        reportText: channelChoice === 'whatsapp' ? whatsappText : emailBody,
        emailSubject,
        channelChoice,
        channelIds:
          channelChoice === 'email'
            ? ['ke_email']
            : channelChoice === 'whatsapp'
            ? ['ke_whatsapp']
            : ['ke_email', 'ke_whatsapp'],
        status: finalStatus,
        statuses,
        gmailMessageId,
      });

      setConfirmModalOpen(false);
      router.push('/result');
    } catch {
      addToast({
        type: 'error',
        title: 'Could not send email',
        description: 'You can use WhatsApp or copy the report on the next screen.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="w-[92%] max-w-5xl mx-auto py-6 sm:py-10 flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => router.push('/voice')}
          className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-full bg-surface hover:bg-surface-2 border border-white/[0.08] text-sm font-medium text-white cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{t.voice.back}</span>
        </button>

        <span className="px-3.5 py-1.5 rounded-full bg-lavender/15 border border-lavender/35 text-lavender text-xs font-medium">
          Draft created • Pending your approval
        </span>
      </div>

      <div className="flex flex-col gap-2">
        <h1 className="font-heading text-3xl sm:text-4xl font-light text-white">
          {t.review.title}
        </h1>
        <p className="text-sm sm:text-base text-secondary-text">{t.review.subtitle}</p>
      </div>

      {/* Summary & Editable Fields Card */}
      <section className="rounded-[24px] bg-surface border border-white/[0.08] divide-y divide-white/[0.08]">
        <div className="p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <span className="w-11 h-11 rounded-full bg-primary text-on-primary flex items-center justify-center shrink-0">
              <Bolt className="w-5 h-5" />
            </span>
            <div>
              <span className="text-xs text-secondary-text block">
                {t.review.summaryCardTitle}
              </span>
              <div className="flex flex-wrap items-center gap-2 mt-1">
                <span className="font-heading text-lg font-semibold text-white">
                  {t.voice.categories[effectiveCategory]}
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-primary/15 text-primary text-xs font-medium">
                  {confidencePct}% {t.review.confidenceLabel}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setEditingFields((v) => !v)}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-surface-2 hover:bg-white/10 border border-white/10 text-xs font-medium text-white cursor-pointer"
          >
            {editingFields ? <Check className="w-3.5 h-3.5 text-primary" /> : <Edit3 className="w-3.5 h-3.5 text-lavender" />}
            <span>{editingFields ? t.voice.save : t.review.editFields}</span>
          </button>
        </div>

        {!editingFields ? (
          <div className="p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <span className="text-xs text-secondary-text block">{t.voice.fields.area}</span>
              <span className="text-sm font-medium text-white mt-1 block">
                {fields.area || t.voice.notProvided}
              </span>
            </div>
            <div>
              <span className="text-xs text-secondary-text block">{t.voice.fields.started}</span>
              <span className="text-sm font-medium text-white mt-1 block">
                {fields.startedAt || t.voice.notProvided}
              </span>
            </div>
            <div>
              <span className="text-xs text-secondary-text block">{t.voice.fields.impact}</span>
              <span className="text-sm font-medium text-white mt-1 block">
                {fields.impact ? t.voice.impacts[fields.impact] : t.voice.notProvided}
              </span>
            </div>
            <div>
              <span className="text-xs text-secondary-text block">
                {t.voice.fields.consumerNumber}
              </span>
              <span className="text-sm font-medium text-white mt-1 block">
                {fields.consumerNumber
                  ? maskConsumerNumber(fields.consumerNumber)
                  : t.voice.notProvided}
              </span>
            </div>
          </div>
        ) : (
          <div className="p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="flex flex-col gap-1.5 text-xs text-secondary-text">
              <span>{t.voice.fields.category}</span>
              <select
                value={effectiveCategory}
                onChange={(e) =>
                  updateFields({
                    category: e.target.value as ComplaintCategory,
                    categoryConfidence: 1,
                  })
                }
                className="bg-surface-2 border border-white/15 rounded-xl px-3 py-2.5 text-sm text-white"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {t.voice.categories[c]}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1.5 text-xs text-secondary-text">
              <span>{t.voice.fields.area}</span>
              <input
                type="text"
                value={fields.area || ''}
                onChange={(e) => updateFields({ area: e.target.value || null })}
                placeholder="e.g. Gulshan-e-Iqbal, Block 13-D"
                className="bg-surface-2 border border-white/15 rounded-xl px-3 py-2.5 text-sm text-white"
              />
            </label>

            <label className="flex flex-col gap-1.5 text-xs text-secondary-text">
              <span>{t.voice.fields.started}</span>
              <input
                type="text"
                value={fields.startedAt || ''}
                onChange={(e) => updateFields({ startedAt: e.target.value || null })}
                placeholder="e.g. Last night, 11:30 PM"
                className="bg-surface-2 border border-white/15 rounded-xl px-3 py-2.5 text-sm text-white"
              />
            </label>

            <label className="flex flex-col gap-1.5 text-xs text-secondary-text">
              <span>{t.voice.fields.impact}</span>
              <select
                value={fields.impact || 'unknown'}
                onChange={(e) => updateFields({ impact: e.target.value as ImpactLevel })}
                className="bg-surface-2 border border-white/15 rounded-xl px-3 py-2.5 text-sm text-white"
              >
                {IMPACTS.map((imp) => (
                  <option key={imp} value={imp}>
                    {t.voice.impacts[imp]}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1.5 text-xs text-secondary-text sm:col-span-2">
              <span>{t.voice.fields.consumerNumber}</span>
              <input
                type="text"
                value={fields.consumerNumber || ''}
                onChange={(e) => updateFields({ consumerNumber: e.target.value || null })}
                placeholder="Optional (e.g. LA-8834912)"
                className="bg-surface-2 border border-white/15 rounded-xl px-3 py-2.5 text-sm text-white"
              />
            </label>
          </div>
        )}
      </section>

      {/* Channel Segmented Control */}
      <section className="rounded-[24px] bg-surface border border-white/[0.08] p-5 sm:p-6 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-heading text-lg font-semibold text-white">
              {t.review.channelTitle}
            </h2>
            <p className="text-xs text-secondary-text mt-0.5">
              {t.review.recipientLabel}: <span className="text-white font-medium">{destinationSummary}</span>
            </p>
          </div>

          {/* Segmented Control */}
          <div
            role="group"
            aria-label={t.review.channelTitle}
            className="inline-flex bg-surface-2 border border-white/[0.08] rounded-full p-1"
          >
            {(['email', 'whatsapp', 'both'] as ChannelChoice[]).map((choice) => {
              const active = channelChoice === choice;
              return (
                <button
                  key={choice}
                  type="button"
                  onClick={() => {
                    setChannelChoice(choice);
                    setPreviewTab(choice === 'whatsapp' ? 'whatsapp' : 'email');
                  }}
                  className={`min-h-[40px] px-4 py-1.5 rounded-full text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-primary text-on-primary'
                      : 'text-secondary-text hover:text-white'
                  }`}
                >
                  {t.review.channels[choice]}
                </button>
              );
            })}
          </div>
        </div>

        {/* Message Preview Tabs */}
        <div className="flex items-center gap-2 border-b border-white/[0.08] pb-3">
          <button
            type="button"
            onClick={() => setPreviewTab('email')}
            className={`min-h-[38px] inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
              previewTab === 'email'
                ? 'bg-lavender text-on-lavender'
                : 'bg-surface-2 text-secondary-text hover:text-white'
            }`}
          >
            <Mail className="w-3.5 h-3.5" />
            <span>{t.review.previewTabs.email}</span>
          </button>
          <button
            type="button"
            onClick={() => setPreviewTab('whatsapp')}
            className={`min-h-[38px] inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
              previewTab === 'whatsapp'
                ? 'bg-primary text-on-primary'
                : 'bg-surface-2 text-secondary-text hover:text-white'
            }`}
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>{t.review.previewTabs.whatsapp}</span>
          </button>
        </div>

        {previewTab === 'email' ? (
          <div className="flex flex-col gap-3">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs text-secondary-text">{t.review.subjectLabel}</span>
              <input
                type="text"
                value={emailSubject}
                onChange={(e) => setEditedSubject(e.target.value)}
                className="w-full rounded-xl bg-surface-2 border border-white/10 px-4 py-2.5 text-sm text-white focus:outline-2 focus:outline-primary"
              />
            </label>
            <textarea
              rows={8}
              value={emailBody}
              onChange={(e) => setEditedBody(e.target.value)}
              aria-label={t.review.previewTabs.email}
              className="w-full rounded-2xl bg-surface-2 border border-white/10 p-4 text-sm text-white leading-relaxed focus:outline-2 focus:outline-primary"
            />
          </div>
        ) : (
          <textarea
            rows={7}
            value={whatsappText}
            onChange={(e) => setEditedWhatsapp(e.target.value)}
            aria-label={t.review.previewTabs.whatsapp}
            className="w-full rounded-2xl bg-surface-2 border border-white/10 p-4 text-sm text-white leading-relaxed focus:outline-2 focus:outline-primary"
          />
        )}
      </section>

      {/* Human Approval Gate */}
      <section className="rounded-[24px] bg-surface border border-white/[0.08] p-5 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5">
        <label className="flex items-center gap-3 cursor-pointer select-none min-h-[48px]">
          <input
            type="checkbox"
            checked={summaryConfirmed}
            onChange={(e) => setSummaryConfirmed(e.target.checked)}
            className="w-5 h-5 rounded accent-[#C7FF32] cursor-pointer"
          />
          <span className="text-sm sm:text-base font-medium text-white">
            {t.review.confirmCheckbox}
          </span>
        </label>

        <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
          <button
            type="button"
            disabled={submitting}
            onClick={handleSaveDraftOnly}
            className="min-h-[48px] flex-1 sm:flex-initial px-5 py-3 rounded-full bg-surface-2 hover:bg-white/10 border border-white/10 text-sm font-medium text-white cursor-pointer disabled:opacity-50"
          >
            {t.review.saveDraftBtn}
          </button>

          <motion.button
            type="button"
            whileTap={summaryConfirmed ? { scale: 0.97 } : undefined}
            disabled={!summaryConfirmed || submitting}
            onClick={() => setConfirmModalOpen(true)}
            className="min-h-[48px] flex-1 sm:flex-initial px-7 py-3 rounded-full bg-primary hover:bg-primary-bright text-on-primary text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all hover:shadow-[0_0_26px_rgba(199,255,50,0.4)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>{t.review.approveBtn}</span>
          </motion.button>
        </div>
      </section>

      {/* Approval Confirmation Popup */}
      <ModalShell
        open={confirmModalOpen}
        onClose={() => setConfirmModalOpen(false)}
        ariaLabel={t.review.approvalModalTitle}
        maxWidthClass="max-w-xl"
      >
        <div className="flex flex-col gap-5">
          <div>
            <h2 className="font-heading text-xl font-semibold text-white">
              {t.review.approvalModalTitle}
            </h2>
            <p className="text-sm text-secondary-text mt-1.5">
              {channelChoice === 'email'
                ? `${t.review.approvalModalEmailDesc} `
                : channelChoice === 'whatsapp'
                ? `${t.review.approvalModalWhatsAppDesc} `
                : `${t.review.approvalModalBothDesc} `}
              <strong className="text-primary">{destinationSummary}</strong>
            </p>
          </div>

          <div className="rounded-2xl bg-surface-2 border border-white/[0.08] p-4 max-h-60 overflow-y-auto">
            {channelChoice !== 'whatsapp' && (
              <p className="text-xs font-semibold text-lavender mb-2">
                {t.review.subjectLabel}: {emailSubject}
              </p>
            )}
            <pre className="whitespace-pre-wrap font-sans text-xs sm:text-sm text-white/90 leading-relaxed">
              {channelChoice === 'whatsapp' ? whatsappText : emailBody}
            </pre>
          </div>

          <div className="flex flex-col-reverse sm:flex-row justify-end gap-3">
            <button
              type="button"
              onClick={() => setConfirmModalOpen(false)}
              className="min-h-[48px] px-6 py-3 rounded-full bg-surface-2 hover:bg-white/10 border border-white/10 text-sm font-medium text-white cursor-pointer"
            >
              {t.review.cancel}
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={handleApprovedSend}
              className="min-h-[48px] px-7 py-3 rounded-full bg-primary hover:bg-primary-bright text-on-primary text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all hover:shadow-[0_0_24px_rgba(199,255,50,0.4)] disabled:opacity-60 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>{submitting ? t.orbStates.connecting : t.review.confirmSend}</span>
            </button>
          </div>
        </div>
      </ModalShell>
    </main>
  );
}
