'use client';

import type { AppRouterInstance } from 'next/dist/shared/lib/app-router-context.shared-runtime';
import { useAwazStore } from '@/store/useAwazStore';

let flowLock = false;

export async function proceedAfterConsent(router: AppRouterInstance): Promise<void> {
  if (flowLock) return;
  const store = useAwazStore.getState();

  if (store.consentModalOpen || store.micModalOpen) {
    return;
  }

  if (store.textMode) {
    store.setSessionActive(true);
    store.setOrbState('idle');
    router.push('/voice');
    return;
  }

  flowLock = true;
  try {
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      store.setMicPermission('unsupported');
      store.setMicModalOpen(true);
      return;
    }

    let permState: PermissionState | 'unsupported' = 'unsupported';
    if (navigator.permissions && typeof navigator.permissions.query === 'function') {
      try {
        const status = await navigator.permissions.query({
          name: 'microphone' as PermissionName,
        });
        permState = status.state;
      } catch {
        permState = 'unsupported';
      }
    }

    if (permState === 'granted') {
      store.setMicPermission('granted');
      store.setTextMode(false);
      store.setSessionActive(true);
      store.setOrbState('connecting');
      router.push('/voice');
      return;
    }

    if (permState === 'denied') {
      store.setMicPermission('denied');
      store.setMicModalOpen(true);
      return;
    }

    if (permState === 'prompt') {
      store.setMicPermission('prompt');
      store.setMicPromptShownThisSession(true);
      store.setMicModalOpen(true);
      return;
    }

    // Permissions API unsupported: show pre-permission popup at most once per session
    if (!store.micPromptShownThisSession) {
      store.setMicPermission('prompt');
      store.setMicPromptShownThisSession(true);
      store.setMicModalOpen(true);
      return;
    }

    store.setTextMode(false);
    store.setSessionActive(true);
    store.setOrbState('connecting');
    router.push('/voice');
  } finally {
    flowLock = false;
  }
}

export async function startComplaintEntryFlow(params: {
  mode: 'voice' | 'text';
  router: AppRouterInstance;
}): Promise<void> {
  if (flowLock) return;
  const store = useAwazStore.getState();

  if (store.consentModalOpen || store.micModalOpen) {
    return;
  }

  const isText = params.mode === 'text';
  store.setTextMode(isText);

  if (!store.user) {
    params.router.push(`/signin?next=${params.mode}`);
    return;
  }

  let accepted = store.consentAccepted;
  if (!accepted) {
    flowLock = true;
    try {
      accepted = await store.loadConsentStatus();
    } finally {
      flowLock = false;
    }
  }

  if (!accepted) {
    useAwazStore.getState().setConsentModalOpen(true);
    return;
  }

  await proceedAfterConsent(params.router);
}
