'use client';

import React, { useEffect, useRef, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import { getDictionary } from '@/i18n';
import { useAwazStore } from '@/store/useAwazStore';

export function ServiceWorkerRegistration() {
  const language = useAwazStore((s) => s.language);
  const t = getDictionary(language);

  const [updateReady, setUpdateReady] = useState(false);
  const waitingWorkerRef = useRef<ServiceWorker | null>(null);
  const refreshingRef = useRef(false);

  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return;
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

    let cancelled = false;

    const onControllerChange = () => {
      if (refreshingRef.current) return;
      refreshingRef.current = true;
      window.location.reload();
    };

    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);

    const register = async () => {
      try {
        const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
        if (cancelled) return;

        if (reg.waiting && navigator.serviceWorker.controller) {
          waitingWorkerRef.current = reg.waiting;
          setUpdateReady(true);
        }

        reg.addEventListener('updatefound', () => {
          const installing = reg.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
              waitingWorkerRef.current = reg.waiting || installing;
              setUpdateReady(true);
            }
          });
        });
      } catch {
        // Ignore service worker registration errors in unsupported contexts
      }
    };

    if (document.readyState === 'complete') {
      register();
    } else {
      window.addEventListener('load', register, { once: true });
    }

    return () => {
      cancelled = true;
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
      window.removeEventListener('load', register);
    };
  }, []);

  if (!updateReady) return null;

  const handleRefresh = () => {
    const waiting = waitingWorkerRef.current;
    if (waiting) {
      waiting.postMessage({ type: 'SKIP_WAITING' });
    } else {
      window.location.reload();
    }
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-4 end-4 z-[65] max-w-sm w-[calc(100vw-2rem)] rounded-2xl border border-primary/50 bg-surface p-4 shadow-2xl flex items-center gap-3"
    >
      <RefreshCw className="w-5 h-5 text-primary shrink-0" />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-white">{t.system.pwaUpdateTitle}</p>
        <p className="text-xs text-secondary-text mt-0.5">{t.system.pwaUpdateDesc}</p>
      </div>
      <button
        type="button"
        onClick={handleRefresh}
        className="min-h-[36px] px-3 py-1.5 rounded-full bg-primary hover:bg-primary-bright text-on-primary text-xs font-semibold shrink-0 cursor-pointer"
      >
        {t.system.pwaUpdateBtn}
      </button>
      <button
        type="button"
        onClick={() => setUpdateReady(false)}
        aria-label={t.system.dismiss}
        className="text-secondary-text hover:text-white p-1 cursor-pointer shrink-0"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}
