'use client';

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { useAwazStore } from '@/store/useAwazStore';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const DISMISS_STORAGE_KEY = 'awaz_pwa_dismissed';
const dismissListeners = new Set<() => void>();

function readDismissedFlag(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(DISMISS_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function writeDismissedFlag() {
  try {
    window.localStorage.setItem(DISMISS_STORAGE_KEY, '1');
  } catch {
    // Ignore storage errors in private/restricted browsers
  }
  for (const listener of dismissListeners) {
    listener();
  }
}

function subscribeDismissed(cb: () => void): () => void {
  dismissListeners.add(cb);
  return () => {
    dismissListeners.delete(cb);
  };
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const mediaStandalone = window.matchMedia?.('(display-mode: standalone)').matches ?? false;
  const iosStandalone = (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
  return mediaStandalone || iosStandalone;
}

function subscribeStandalone(cb: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const mq = window.matchMedia?.('(display-mode: standalone)');
  mq?.addEventListener?.('change', cb);
  window.addEventListener('appinstalled', cb);
  return () => {
    mq?.removeEventListener?.('change', cb);
    window.removeEventListener('appinstalled', cb);
  };
}

function detectIosSafari(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  return /iPad|iPhone|iPod/.test(ua) || (ua.includes('Mac') && 'ontouchend' in document);
}

const subscribeNoop = () => () => {};

export function usePWAInstall() {
  const storeDismissed = useAwazStore((s) => s.pwaHintDismissed);
  const dismissStoreHint = useAwazStore((s) => s.dismissPwaHint);

  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installedNow, setInstalledNow] = useState(false);

  const standaloneSnapshot = useSyncExternalStore(
    subscribeStandalone,
    detectStandalone,
    () => false
  );
  const isIos = useSyncExternalStore(subscribeNoop, detectIosSafari, () => false);
  const persistedDismissed = useSyncExternalStore(
    subscribeDismissed,
    readDismissedFlag,
    () => false
  );

  const isStandalone = standaloneSnapshot || installedNow;

  useEffect(() => {
    const onBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const onAppInstalled = () => {
      setDeferredPrompt(null);
      setInstalledNow(true);
      writeDismissedFlag();
      dismissStoreHint();
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('appinstalled', onAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, [dismissStoreHint]);

  const dismiss = useCallback(() => {
    writeDismissedFlag();
    dismissStoreHint();
  }, [dismissStoreHint]);

  const promptInstall = useCallback(async (): Promise<'accepted' | 'dismissed' | 'ios' | 'manual'> => {
    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        setDeferredPrompt(null);
        if (choice.outcome === 'accepted') {
          setInstalledNow(true);
          dismiss();
          return 'accepted';
        }
        return 'dismissed';
      } catch {
        setDeferredPrompt(null);
        return 'manual';
      }
    }
    if (isIos) {
      return 'ios';
    }
    return 'manual';
  }, [deferredPrompt, dismiss, isIos]);

  return {
    canPromptInstall: Boolean(deferredPrompt),
    isStandalone,
    isIos,
    dismissed: storeDismissed || persistedDismissed,
    promptInstall,
    dismiss,
  };
}
