'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertCircle,
  Bolt,
  FileText,
  Gauge,
  History,
  Lock,
  Mic,
  Plus,
  Search,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { getDictionary } from '@/i18n';
import { useAwazStore } from '@/store/useAwazStore';
import { isFirebaseBrowserConfigured } from '@/lib/firebaseClient';
import { formatPakistanTime } from '@/lib/hazard';
import { ModalShell } from '@/components/ui/ModalShell';
import type { ComplaintCategory, ComplaintRecord } from '@/types/awaz';

type FilterKey = 'all' | 'outage' | 'voltage' | 'transformer' | 'meter' | 'billing';

function getCategoryIcon(category: ComplaintCategory) {
  switch (category) {
    case 'power_outage':
      return Bolt;
    case 'voltage_problem':
      return Activity;
    case 'transformer_feeder':
      return Zap;
    case 'meter_complaint':
      return Gauge;
    default:
      return FileText;
  }
}

export default function ComplaintsPage() {
  const user = useAwazStore((s) => s.user);
  const authInitialized = useAwazStore((s) => s.authInitialized);
  const useMocks = useAwazStore((s) => s.useMocks);
  const language = useAwazStore((s) => s.language);
  const complaints = useAwazStore((s) => s.complaints);
  const complaintsLoading = useAwazStore((s) => s.complaintsLoading);
  const loadComplaints = useAwazStore((s) => s.loadComplaints);
  const deleteComplaintRecord = useAwazStore((s) => s.deleteComplaintRecord);
  const addToast = useAwazStore((s) => s.addToast);

  const [filter, setFilter] = useState<FilterKey>('all');
  const [search, setSearch] = useState('');
  const [selectedRecord, setSelectedRecord] = useState<ComplaintRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ComplaintRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const complaintsLoadedForUid = useAwazStore((s) => s.complaintsLoadedForUid);

  const t = getDictionary(language);
  const firebaseConfigured = isFirebaseBrowserConfigured();
  const guestBlocked = !useMocks && firebaseConfigured && authInitialized && !user;

  useEffect(() => {
    if (!authInitialized || guestBlocked) return;
    const targetUid = user?.uid || (useMocks ? 'demo-user-karachi-01' : null);
    if (targetUid && complaintsLoadedForUid !== targetUid) {
      loadComplaints();
    }
  }, [authInitialized, complaintsLoadedForUid, guestBlocked, loadComplaints, useMocks, user?.uid]);

  const filtered = useMemo(() => {
    return complaints.filter((c) => {
      if (filter === 'outage' && c.category !== 'power_outage') return false;
      if (filter === 'voltage' && c.category !== 'voltage_problem') return false;
      if (filter === 'transformer' && c.category !== 'transformer_feeder') return false;
      if (filter === 'meter' && c.category !== 'meter_complaint') return false;
      if (filter === 'billing' && c.category !== 'billing_complaint') return false;

      if (search.trim()) {
        const q = search.toLowerCase();
        const catLabel = (t.voice.categories[c.category] ?? c.category).toLowerCase();
        return (
          c.area.toLowerCase().includes(q) ||
          c.summary.toLowerCase().includes(q) ||
          catLabel.includes(q) ||
          c.status.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [complaints, filter, search, t.voice.categories]);

  const filterChips: { key: FilterKey; label: string }[] = [
    { key: 'all', label: t.complaints.filters.all },
    { key: 'outage', label: t.complaints.filters.outage },
    { key: 'voltage', label: t.complaints.filters.voltage },
    { key: 'transformer', label: t.complaints.filters.transformer },
    { key: 'meter', label: t.complaints.filters.meter },
    { key: 'billing', label: t.complaints.filters.billing },
  ];

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setErrorMsg(null);
    setDeleting(true);
    try {
      await deleteComplaintRecord(deleteTarget.id);
      if (selectedRecord?.id === deleteTarget.id) {
        setSelectedRecord(null);
      }
      setDeleteTarget(null);
      addToast({ type: 'info', title: 'Complaint record deleted' });
    } catch (err) {
      setDeleteTarget(null);
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not delete complaint record.'
      );
    } finally {
      setDeleting(false);
    }
  };

  if (guestBlocked) {
    return (
      <main className="w-[92%] max-w-md mx-auto py-14">
        <div className="rounded-[28px] bg-surface border border-white/[0.08] p-6 sm:p-8 flex flex-col items-center text-center gap-5">
          <div className="w-14 h-14 rounded-full bg-primary/15 border border-primary/35 text-primary flex items-center justify-center">
            <Lock className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-heading text-2xl font-light text-white">{t.signin.title}</h1>
            <p className="text-sm text-secondary-text mt-2">{t.signin.subtitle}</p>
          </div>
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

  return (
    <main className="w-[92%] max-w-[1340px] mx-auto py-6 sm:py-10 flex flex-col gap-6">
      {/* Header + Search */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-heading text-3xl sm:text-4xl font-light text-white">
            {t.complaints.title}
          </h1>
          <p className="text-sm sm:text-base text-secondary-text mt-1">
            {t.complaints.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
          <div className="flex-1 min-w-[200px] sm:w-72 flex items-center gap-2 bg-surface border border-white/[0.08] rounded-full px-4 py-2">
            <Search className="w-4 h-4 text-secondary-text shrink-0" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.complaints.searchPlaceholder}
              className="flex-1 min-w-0 min-h-[36px] bg-transparent text-sm text-white placeholder:text-secondary-text focus:outline-none"
            />
          </div>

          <Link
            href="/voice"
            className="min-h-[48px] px-5 py-2.5 rounded-full bg-primary hover:bg-primary-bright text-on-primary text-sm font-semibold inline-flex items-center gap-2 shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>{t.result.newComplaintBtn}</span>
          </Link>
        </div>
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

      {/* Filter Chips */}
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter complaints">
        {filterChips.map((chip) => {
          const active = filter === chip.key;
          return (
            <button
              key={chip.key}
              type="button"
              onClick={() => setFilter(chip.key)}
              className={`min-h-[44px] px-4 py-1.5 rounded-full text-xs sm:text-sm font-medium border transition-colors cursor-pointer ${
                active
                  ? 'bg-primary text-on-primary border-primary'
                  : 'bg-surface border-white/[0.08] text-secondary-text hover:text-white'
              }`}
            >
              {chip.label}
            </button>
          );
        })}
      </div>

      {/* Skeleton Loaders */}
      {complaintsLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-44 rounded-[24px] bg-surface border border-white/[0.08] p-5 animate-pulse flex flex-col justify-between"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-surface-2" />
                <div className="h-4 w-40 rounded bg-surface-2" />
              </div>
              <div className="h-3 w-full rounded bg-surface-2" />
              <div className="h-6 w-32 rounded-full bg-surface-2" />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        /* Friendly Empty State */
        <div className="rounded-[28px] bg-surface border border-white/[0.08] p-10 sm:p-14 flex flex-col items-center text-center gap-4">
          <div className="w-14 h-14 rounded-full bg-surface-2 text-primary flex items-center justify-center">
            <History className="w-7 h-7" />
          </div>
          <div className="max-w-md flex flex-col gap-1.5">
            <h2 className="font-heading text-xl font-semibold text-white">
              {t.complaints.emptyTitle}
            </h2>
            <p className="text-sm text-secondary-text">{t.complaints.emptyDesc}</p>
          </div>
          <Link
            href="/voice"
            className="min-h-[48px] px-6 py-3 rounded-full bg-primary hover:bg-primary-bright text-on-primary text-sm font-semibold inline-flex items-center gap-2 mt-2"
          >
            <Mic className="w-4 h-4" />
            <span>{t.complaints.startNew}</span>
          </Link>
        </div>
      ) : (
        /* Complaint Cards Grid */
        <ul className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((item) => {
            const Icon = getCategoryIcon(item.category);
            return (
              <li
                key={item.id}
                className="rounded-[24px] bg-surface border border-white/[0.08] hover:border-white/20 p-5 flex flex-col justify-between gap-4 transition-colors min-w-0"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-10 h-10 rounded-full bg-primary/15 text-primary flex items-center justify-center shrink-0">
                      <Icon className="w-5 h-5" />
                    </span>
                    <div className="min-w-0">
                      <h2 className="text-sm font-semibold text-white truncate">
                        {t.voice.categories[item.category]}
                      </h2>
                      <p className="text-xs text-secondary-text truncate">{item.area}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(item)}
                    aria-label={`${t.complaints.deleteBtn} ${item.area}`}
                    className="min-w-[44px] min-h-[44px] w-11 h-11 rounded-full hover:bg-emergency/15 text-secondary-text hover:text-emergency flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <p className="text-xs text-secondary-text line-clamp-2 leading-relaxed">
                  {item.summary}
                </p>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
                  <span
                    className={`px-3 py-1 rounded-full text-[11px] font-medium ${
                      item.status === 'Email sent from your Gmail' ||
                      item.status === 'Reference number added'
                        ? 'bg-primary/15 text-primary'
                        : item.status === 'WhatsApp opened' ||
                          item.status === 'Draft saved in your Gmail'
                        ? 'bg-lavender/15 text-lavender'
                        : 'bg-surface-2 text-white'
                    }`}
                  >
                    {item.status}
                  </span>

                  <div className="flex items-center gap-2">
                    {item.consumerRefMasked && (
                      <span className="text-[11px] font-mono text-secondary-text">
                        {item.consumerRefMasked}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => setSelectedRecord(item)}
                      className="min-h-[36px] px-2 text-xs font-medium text-primary hover:underline cursor-pointer"
                    >
                      View
                    </button>
                  </div>
                </div>

                <span className="text-[11px] text-outline">
                  {formatPakistanTime(item.createdAt, language)}
                </span>
              </li>
            );
          })}
        </ul>
      )}

      {/* Detail Drawer Modal */}
      <ModalShell
        open={!!selectedRecord}
        onClose={() => setSelectedRecord(null)}
        ariaLabel={t.complaints.detailsDrawerTitle}
        variant="sheet"
        maxWidthClass="max-w-xl"
      >
        {selectedRecord && (
          <div className="flex flex-col gap-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-heading text-xl font-semibold text-white">
                  {t.complaints.detailsDrawerTitle}
                </h2>
                <p className="text-xs text-secondary-text mt-0.5">
                  {formatPakistanTime(selectedRecord.createdAt, language)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRecord(null)}
                aria-label="Close drawer"
                className="min-w-[44px] min-h-[44px] w-11 h-11 rounded-full bg-surface-2 flex items-center justify-center text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              {selectedRecord.statuses.map((st) => (
                <span
                  key={st}
                  className="px-3 py-1 rounded-full bg-primary/15 border border-primary/30 text-primary text-xs font-medium"
                >
                  {st}
                </span>
              ))}
            </div>

            <div className="rounded-2xl bg-surface-2 border border-white/[0.08] p-4 grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-secondary-text block">{t.voice.fields.category}</span>
                <span className="text-white font-medium mt-0.5 block">
                  {t.voice.categories[selectedRecord.category]}
                </span>
              </div>
              <div>
                <span className="text-secondary-text block">{t.voice.fields.area}</span>
                <span className="text-white font-medium mt-0.5 block">
                  {selectedRecord.area}
                </span>
              </div>
              <div>
                <span className="text-secondary-text block">{t.voice.fields.started}</span>
                <span className="text-white font-medium mt-0.5 block">
                  {selectedRecord.startedAt}
                </span>
              </div>
              <div>
                <span className="text-secondary-text block">
                  {t.complaints.consumerMaskedLabel}
                </span>
                <span className="text-white font-mono mt-0.5 block">
                  {selectedRecord.consumerRefMasked || t.voice.notProvided}
                </span>
              </div>
              {selectedRecord.userReference && (
                <div className="col-span-2">
                  <span className="text-secondary-text block">{t.result.refLabel}</span>
                  <span className="text-primary font-mono mt-0.5 block">
                    {selectedRecord.userReference}
                  </span>
                </div>
              )}
            </div>

            <div className="rounded-2xl bg-surface-2 border border-white/[0.08] p-4">
              <pre className="whitespace-pre-wrap font-sans text-xs sm:text-sm text-white/90 leading-relaxed">
                {selectedRecord.reportText}
              </pre>
            </div>

            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setDeleteTarget(selectedRecord)}
                className="min-h-[44px] px-5 py-2.5 rounded-full bg-emergency/15 hover:bg-emergency/25 border border-emergency/40 text-emergency text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>{t.complaints.deleteBtn}</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedRecord(null)}
                className="min-h-[44px] px-6 py-2.5 rounded-full bg-surface-2 text-white text-sm font-medium cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </ModalShell>

      {/* Delete Confirmation Modal */}
      <ModalShell
        open={!!deleteTarget}
        onClose={() => !deleting && setDeleteTarget(null)}
        ariaLabel={t.complaints.deleteConfirmTitle}
        maxWidthClass="max-w-md"
      >
        <div className="flex flex-col gap-5">
          <div>
            <h2 className="font-heading text-xl font-semibold text-white">
              {t.complaints.deleteConfirmTitle}
            </h2>
            <p className="text-sm text-secondary-text mt-1">
              {t.complaints.deleteConfirmDesc}
            </p>
          </div>
          <div className="flex justify-end gap-3">
            <button
              type="button"
              disabled={deleting}
              onClick={() => setDeleteTarget(null)}
              className="min-h-[44px] px-5 py-2.5 rounded-full bg-surface-2 text-sm text-white cursor-pointer disabled:opacity-50"
            >
              {t.complaints.cancel}
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={handleConfirmDelete}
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
