'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertCircle, CheckCircle2, Lock, RefreshCw, ShieldCheck, XCircle } from 'lucide-react';
import {
  getClientBundleEnvStatus,
  getPublicFirebaseAuthDomain,
  isUseMocksEnabled,
} from '@/lib/firebaseClient';
import { ApiClientError, apiFetch } from '@/services/apiClient';
import { useAwazStore } from '@/store/useAwazStore';

interface ServerVarItem {
  name: string;
  required: boolean;
  present: boolean;
}

interface DiagnosticsChecks {
  privateKeyPem: { valid: boolean; reason: string };
  projectIdMatchesPublic: boolean;
  firestoreCheck: {
    ok: boolean;
    code?: string;
    diagnostic?: string;
    message?: string;
  };
}

interface DiagnosticsApiResponse {
  serviceMode: 'real' | 'mock';
  serverVars: ServerVarItem[];
  checks?: DiagnosticsChecks;
}

export default function DiagnosticsPage() {
  const user = useAwazStore((s) => s.user);
  const authInitialized = useAwazStore((s) => s.authInitialized);
  const firebaseConfigError = useAwazStore((s) => s.firebaseConfigError);

  const useMocks = isUseMocksEnabled();
  const serviceMode = useMocks ? 'mock' : 'real';
  const authDomain = getPublicFirebaseAuthDomain();
  const clientVars = getClientBundleEnvStatus();

  const [refreshTick, setRefreshTick] = useState(0);
  const [serverData, setServerData] = useState<DiagnosticsApiResponse | null>(null);
  const [serverError, setServerError] = useState<{ status: number; message: string } | null>(null);
  const [manualRefreshing, setManualRefreshing] = useState(false);

  useEffect(() => {
    if (!authInitialized || !user || useMocks) {
      return;
    }

    let cancelled = false;
    apiFetch<DiagnosticsApiResponse>('/api/diagnostics', { method: 'GET' })
      .then((res) => {
        if (cancelled) return;
        setServerData(res);
        setServerError(null);
        setManualRefreshing(false);
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof ApiClientError) {
          setServerError({ status: err.status, message: err.message });
        } else {
          setServerError({
            status: 500,
            message: 'Could not inspect server diagnostics.',
          });
        }
        setServerData(null);
        setManualRefreshing(false);
      });

    return () => {
      cancelled = true;
    };
  }, [authInitialized, refreshTick, useMocks, user]);

  const handleRefresh = useCallback(() => {
    setManualRefreshing(true);
    setServerError(null);
    setRefreshTick((prev) => prev + 1);
  }, []);

  const serverLoading =
    Boolean(authInitialized && user && !useMocks && !serverData && !serverError) || manualRefreshing;

  return (
    <main className="w-[92%] max-w-4xl mx-auto py-8 sm:py-12 flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-3xl font-light text-white">Runtime Diagnostics</h1>
          <p className="text-sm text-secondary-text mt-1">
            Client bundle and protected server environment presence checks (boolean status only, no secrets).
          </p>
        </div>
        <span
          className={`px-4 py-1.5 rounded-full text-xs font-semibold uppercase tracking-wider border ${
            serviceMode === 'mock'
              ? 'bg-lavender/15 border-lavender/40 text-lavender'
              : 'bg-primary/15 border-primary/40 text-primary'
          }`}
        >
          Service Mode: {serviceMode}
        </span>
      </div>

      {/* Mode & Auth Domain Overview */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="rounded-[24px] bg-surface border border-white/[0.08] p-5 flex flex-col gap-1.5">
          <span className="text-xs uppercase tracking-wider text-secondary-text">Active Service Mode</span>
          <span className="font-heading text-xl font-semibold text-white">
            {serviceMode === 'mock' ? 'mock (NEXT_PUBLIC_USE_MOCKS=true)' : 'real (Firebase & Gemini)'}
          </span>
        </div>

        <div className="rounded-[24px] bg-surface border border-white/[0.08] p-5 flex flex-col gap-1.5">
          <span className="text-xs uppercase tracking-wider text-secondary-text">Firebase authDomain</span>
          <span
            className={`font-mono text-sm break-all ${
              authDomain === 'missing' ? 'text-emergency' : 'text-primary'
            }`}
          >
            {authDomain}
          </span>
        </div>
      </section>

      {!useMocks && firebaseConfigError && (
        <div
          role="alert"
          className="rounded-[24px] bg-emergency/15 border border-emergency p-4 flex items-start gap-3 text-sm text-white"
        >
          <AlertCircle className="w-5 h-5 text-emergency shrink-0 mt-0.5" />
          <span>{firebaseConfigError}</span>
        </div>
      )}

      {/* Client Bundle NEXT_PUBLIC_* Status */}
      <section className="rounded-[24px] bg-surface border border-white/[0.08] p-6 flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-heading text-lg font-semibold text-white">
            Client Bundle Environment Variables (NEXT_PUBLIC_*)
          </h2>
          <span className="text-xs text-secondary-text">Values hidden</span>
        </div>

        <ul className="divide-y divide-white/[0.06]">
          {clientVars.map((item) => (
            <li
              key={item.name}
              className="py-3 flex flex-wrap items-center justify-between gap-3 text-sm"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <code className="font-mono text-xs sm:text-sm text-white break-all">{item.name}</code>
                <span className="text-[11px] text-secondary-text">
                  {item.required ? '(required)' : '(optional)'}
                </span>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border ${
                  item.present
                    ? 'bg-primary/15 border-primary/35 text-primary'
                    : item.required
                    ? 'bg-emergency/15 border-emergency/40 text-emergency'
                    : 'bg-surface-2 border-white/10 text-secondary-text'
                }`}
              >
                {item.present ? (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                ) : (
                  <XCircle className="w-3.5 h-3.5" />
                )}
                <span>{item.present ? 'present' : 'missing'}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      {/* Protected Server-Only Variables */}
      <section className="rounded-[24px] bg-surface border border-white/[0.08] p-6 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-primary" />
            <h2 className="font-heading text-lg font-semibold text-white">
              Server-Only Variables (Protected /api/diagnostics)
            </h2>
          </div>
          {user && !useMocks && (
            <button
              type="button"
              disabled={serverLoading}
              onClick={handleRefresh}
              className="min-h-[38px] px-3.5 py-1.5 rounded-full bg-surface-2 hover:bg-white/10 border border-white/10 text-xs font-medium text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${serverLoading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          )}
        </div>

        {useMocks ? (
          <p className="text-sm text-secondary-text">
            Mock mode is enabled (<code className="font-mono text-lavender">NEXT_PUBLIC_USE_MOCKS=true</code>). Protected server diagnostics are skipped in mock mode.
          </p>
        ) : !user ? (
          <div className="rounded-2xl bg-surface-2 border border-white/[0.08] p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3 text-sm text-secondary-text">
              <Lock className="w-4 h-4 text-lavender shrink-0" />
              <span>Sign in with Google to verify server-only variables via the protected API route.</span>
            </div>
            <Link
              href="/signin?next=diagnostics"
              className="min-h-[40px] px-4 py-2 rounded-full bg-primary text-on-primary text-xs font-semibold inline-flex items-center"
            >
              Sign in
            </Link>
          </div>
        ) : serverLoading ? (
          <p className="text-sm text-secondary-text">Checking server configuration...</p>
        ) : serverError ? (
          <div
            role="alert"
            className="rounded-2xl bg-emergency/15 border border-emergency/50 p-4 flex items-start gap-3 text-sm text-white"
          >
            <AlertCircle className="w-5 h-5 text-emergency shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">HTTP {serverError.status}</p>
              <p className="text-xs text-white/90 mt-0.5">{serverError.message}</p>
            </div>
          </div>
        ) : serverData ? (
          <div className="flex flex-col gap-5">
            {serverData.checks && (
              <div className="rounded-2xl bg-surface-2 border border-white/[0.08] p-4 flex flex-col gap-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-secondary-text">
                  Live Firebase & Firestore Checks
                </h3>
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="text-white">FIREBASE_PRIVATE_KEY PEM format</span>
                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border ${
                      serverData.checks.privateKeyPem.valid
                        ? 'bg-primary/15 border-primary/35 text-primary'
                        : 'bg-emergency/15 border-emergency/40 text-emergency'
                    }`}
                  >
                    {serverData.checks.privateKeyPem.valid ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5" />
                    )}
                    <span>{serverData.checks.privateKeyPem.reason}</span>
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="text-white">
                    FIREBASE_PROJECT_ID matches NEXT_PUBLIC_FIREBASE_PROJECT_ID
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border ${
                      serverData.checks.projectIdMatchesPublic
                        ? 'bg-primary/15 border-primary/35 text-primary'
                        : 'bg-emergency/15 border-emergency/40 text-emergency'
                    }`}
                  >
                    {serverData.checks.projectIdMatchesPublic ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5" />
                    )}
                    <span>{serverData.checks.projectIdMatchesPublic ? 'matched' : 'mismatch'}</span>
                  </span>
                </div>
                <div className="flex flex-col gap-1.5 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-white">Firestore query (/api/complaints check)</span>
                    <span
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border ${
                        serverData.checks.firestoreCheck.ok
                          ? 'bg-primary/15 border-primary/35 text-primary'
                          : 'bg-emergency/15 border-emergency/40 text-emergency'
                      }`}
                    >
                      {serverData.checks.firestoreCheck.ok ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {serverData.checks.firestoreCheck.ok
                          ? 'reachable'
                          : serverData.checks.firestoreCheck.diagnostic ||
                            serverData.checks.firestoreCheck.code ||
                            'failed'}
                      </span>
                    </span>
                  </div>
                  {!serverData.checks.firestoreCheck.ok && serverData.checks.firestoreCheck.message && (
                    <p className="text-xs text-emergency">
                      {serverData.checks.firestoreCheck.message}
                    </p>
                  )}
                </div>
              </div>
            )}

            <ul className="divide-y divide-white/[0.06]">
              {serverData.serverVars.map((item) => (
                <li
                  key={item.name}
                  className="py-3 flex flex-wrap items-center justify-between gap-3 text-sm"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <code className="font-mono text-xs sm:text-sm text-white break-all">{item.name}</code>
                    <span className="text-[11px] text-secondary-text">
                      {item.required ? '(required)' : '(optional)'}
                    </span>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border ${
                      item.present
                        ? 'bg-primary/15 border-primary/35 text-primary'
                        : item.required
                        ? 'bg-emergency/15 border-emergency/40 text-emergency'
                        : 'bg-surface-2 border-white/10 text-secondary-text'
                    }`}
                  >
                    {item.present ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5" />
                    )}
                    <span>{item.present ? 'present' : 'missing'}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>
    </main>
  );
}
