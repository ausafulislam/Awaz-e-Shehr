'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Edit3,
  X,
} from 'lucide-react';
import { getDictionary } from '@/i18n';
import { useAwazStore } from '@/store/useAwazStore';
import type { ComplaintCategory, ComplaintFields, ImpactLevel } from '@/types/awaz';
import { ModalShell } from '@/components/ui/ModalShell';
import { maskConsumerNumber } from '@/lib/hazard';

interface ComplaintDetailsPanelProps {
  mobileSheetOpen: boolean;
  onCloseMobileSheet: () => void;
}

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

export function ComplaintDetailsPanel({
  mobileSheetOpen,
  onCloseMobileSheet,
}: ComplaintDetailsPanelProps) {
  const router = useRouter();
  const language = useAwazStore((s) => s.language);
  const fields = useAwazStore((s) => s.fields);
  const updateFields = useAwazStore((s) => s.updateFields);
  const recentlyUpdatedFields = useAwazStore((s) => s.recentlyUpdatedFields);

  const [editingKey, setEditingKey] = useState<keyof ComplaintFields | null>(null);
  const [draftVal, setDraftVal] = useState('');

  const t = getDictionary(language);

  const startEdit = (key: keyof ComplaintFields, current: string) => {
    setEditingKey(key);
    setDraftVal(current);
  };

  const commitEdit = (key: keyof ComplaintFields) => {
    if (key === 'category') {
      updateFields({
        category: (draftVal as ComplaintCategory) || null,
        categoryConfidence: 1,
      });
    } else if (key === 'impact') {
      updateFields({ impact: (draftVal as ImpactLevel) || null });
    } else if (key === 'hazardDetected') {
      updateFields({ hazardDetected: draftVal === 'true' });
    } else {
      updateFields({ [key]: draftVal.trim() || null } as Partial<ComplaintFields>);
    }
    setEditingKey(null);
  };

  const isFlashing = (key: keyof ComplaintFields) => recentlyUpdatedFields.includes(key);

  const rows: {
    key: keyof ComplaintFields;
    label: string;
    displayValue: string;
    rawValue: string;
    filled: boolean;
    type: 'category' | 'impact' | 'hazard' | 'text';
  }[] = [
    {
      key: 'category',
      label: t.voice.fields.category,
      displayValue: fields.category
        ? t.voice.categories[fields.category] ?? fields.category
        : t.voice.notProvided,
      rawValue: fields.category ?? 'power_outage',
      filled: !!fields.category,
      type: 'category',
    },
    {
      key: 'area',
      label: t.voice.fields.area,
      displayValue: fields.area || t.voice.notProvided,
      rawValue: fields.area || '',
      filled: !!fields.area,
      type: 'text',
    },
    {
      key: 'startedAt',
      label: t.voice.fields.started,
      displayValue: fields.startedAt || t.voice.notProvided,
      rawValue: fields.startedAt || '',
      filled: !!fields.startedAt,
      type: 'text',
    },
    {
      key: 'impact',
      label: t.voice.fields.impact,
      displayValue: fields.impact
        ? t.voice.impacts[fields.impact] ?? fields.impact
        : t.voice.notProvided,
      rawValue: fields.impact ?? 'multiple_homes',
      filled: !!fields.impact,
      type: 'impact',
    },
    {
      key: 'consumerNumber',
      label: t.voice.fields.consumerNumber,
      displayValue: fields.consumerNumber
        ? maskConsumerNumber(fields.consumerNumber) ?? fields.consumerNumber
        : t.voice.notProvided,
      rawValue: fields.consumerNumber || '',
      filled: !!fields.consumerNumber,
      type: 'text',
    },
    {
      key: 'hazardDetected',
      label: t.voice.fields.hazard,
      displayValue: fields.hazardDetected ? 'Yes — Safety alert triggered' : 'No hazard reported',
      rawValue: fields.hazardDetected ? 'true' : 'false',
      filled: true,
      type: 'hazard',
    },
  ];

  const readyCount = [fields.category, fields.area, fields.startedAt, fields.impact].filter(
    Boolean
  ).length;

  const panelBody = (
    <div className="flex flex-col gap-4 h-full">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="font-heading text-lg font-semibold text-white">
            {t.voice.detailsTitle}
          </h2>
          <p className="text-xs text-secondary-text">
            {readyCount}/4 core fields collected
          </p>
        </div>
        <button
          type="button"
          onClick={onCloseMobileSheet}
          aria-label="Close details"
          className="lg:hidden w-9 h-9 rounded-full bg-surface-2 flex items-center justify-center text-white cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <ul className="flex flex-col gap-2.5 flex-1">
        {rows.map((row) => {
          const isEditing = editingKey === row.key;
          const flash = isFlashing(row.key);
          const isHazardRow = row.key === 'hazardDetected' && fields.hazardDetected;

          return (
            <li
              key={row.key}
              className={`rounded-2xl border p-3.5 transition-colors ${
                flash
                  ? 'animate-lime-flash'
                  : isHazardRow
                  ? 'bg-emergency/15 border-emergency/60'
                  : 'bg-surface border-white/[0.08]'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <span className="text-[11px] font-medium uppercase tracking-wider text-secondary-text block">
                    {row.label}
                  </span>

                  {!isEditing ? (
                    <div className="flex items-center gap-2 mt-1">
                      {row.key === 'hazardDetected' && fields.hazardDetected ? (
                        <AlertTriangle className="w-4 h-4 text-emergency shrink-0" />
                      ) : row.filled && row.key !== 'hazardDetected' ? (
                        <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
                      ) : null}
                      <span
                        className={`text-sm font-medium break-words ${
                          isHazardRow
                            ? 'text-emergency'
                            : row.filled
                            ? 'text-white'
                            : 'text-secondary-text italic'
                        }`}
                      >
                        {row.displayValue}
                      </span>
                    </div>
                  ) : (
                    <div className="mt-2 flex items-center gap-2">
                      {row.type === 'category' ? (
                        <select
                          value={draftVal}
                          onChange={(e) => setDraftVal(e.target.value)}
                          className="flex-1 bg-surface-2 border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-2 focus:outline-primary"
                        >
                          {CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {t.voice.categories[cat]}
                            </option>
                          ))}
                        </select>
                      ) : row.type === 'impact' ? (
                        <select
                          value={draftVal}
                          onChange={(e) => setDraftVal(e.target.value)}
                          className="flex-1 bg-surface-2 border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-2 focus:outline-primary"
                        >
                          {IMPACTS.map((imp) => (
                            <option key={imp} value={imp}>
                              {t.voice.impacts[imp]}
                            </option>
                          ))}
                        </select>
                      ) : row.type === 'hazard' ? (
                        <select
                          value={draftVal}
                          onChange={(e) => setDraftVal(e.target.value)}
                          className="flex-1 bg-surface-2 border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-2 focus:outline-primary"
                        >
                          <option value="false">No hazard reported</option>
                          <option value="true">Yes — Safety hazard</option>
                        </select>
                      ) : (
                        <input
                          type="text"
                          value={draftVal}
                          onChange={(e) => setDraftVal(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              commitEdit(row.key);
                            }
                          }}
                          className="flex-1 bg-surface-2 border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-2 focus:outline-primary"
                          autoFocus
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => commitEdit(row.key)}
                        aria-label={t.voice.save}
                        className="w-8 h-8 rounded-full bg-primary text-on-primary flex items-center justify-center shrink-0 cursor-pointer"
                      >
                        <Check className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>

                {!isEditing && (
                  <button
                    type="button"
                    onClick={() => startEdit(row.key, row.rawValue)}
                    aria-label={`${t.voice.edit} ${row.label}`}
                    className="min-w-[36px] min-h-[36px] rounded-full hover:bg-surface-2 text-secondary-text hover:text-primary flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      <button
        type="button"
        onClick={() => {
          onCloseMobileSheet();
          router.push('/review');
        }}
        className={`min-h-[48px] w-full px-5 py-3 rounded-full text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all active:scale-[0.97] cursor-pointer ${
          readyCount >= 2
            ? 'bg-primary hover:bg-primary-bright text-on-primary shadow-[0_0_24px_rgba(199,255,50,0.3)]'
            : 'bg-surface-2 hover:bg-white/10 text-white border border-white/10'
        }`}
      >
        <span>{t.voice.proceedReview}</span>
        <ArrowRight className="w-4 h-4" />
      </button>
    </div>
  );

  return (
    <>
      {/* Desktop Persistent Side Panel */}
      <aside
        aria-label={t.voice.detailsTitle}
        className="hidden lg:flex flex-col rounded-[28px] bg-surface/90 border border-white/[0.08] p-5 w-full"
      >
        {panelBody}
      </aside>

      {/* Mobile Bottom Sheet */}
      <ModalShell
        open={mobileSheetOpen}
        onClose={onCloseMobileSheet}
        ariaLabel={t.voice.detailsTitle}
        variant="sheet"
      >
        {panelBody}
      </ModalShell>
    </>
  );
}
