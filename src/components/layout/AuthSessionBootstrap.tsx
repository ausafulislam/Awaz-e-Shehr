'use client';

import { useEffect } from 'react';
import {
  getFirebaseConfigErrorMessage,
  isUseMocksEnabled,
} from '@/lib/firebaseClient';
import { readGmailSession } from '@/lib/gmailSession';
import {
  AuthFlowError,
  consumePendingRedirectResult,
  subscribeToAuthChanges,
} from '@/services/realAuthService';
import { useAwazStore } from '@/store/useAwazStore';

function clearStaleMockStorage() {
  if (typeof window === 'undefined') return;
  const knownKeys = ['awaz_mock_user', 'awaz_demo_user', 'awaz-store', 'mockUser', 'demoUser'];
  for (const storage of [window.localStorage, window.sessionStorage]) {
    try {
      for (const key of knownKeys) {
        storage.removeItem(key);
      }
      for (let i = storage.length - 1; i >= 0; i -= 1) {
        const key = storage.key(i);
        if (key && /awaz.*(mock|demo)/i.test(key)) {
          storage.removeItem(key);
        }
      }
    } catch {
      // Ignore storage access restrictions
    }
  }
}

export function AuthSessionBootstrap() {
  const setUserSession = useAwazStore((s) => s.setUserSession);
  const setAuthInitialized = useAwazStore((s) => s.setAuthInitialized);
  const setFirebaseConfigError = useAwazStore((s) => s.setFirebaseConfigError);
  const loadComplaints = useAwazStore((s) => s.loadComplaints);
  const loadConsentStatus = useAwazStore((s) => s.loadConsentStatus);
  const addToast = useAwazStore((s) => s.addToast);

  useEffect(() => {
    const mocksEnabled = isUseMocksEnabled();

    if (mocksEnabled) {
      setFirebaseConfigError(null);
      setAuthInitialized(true);
      return;
    }

    clearStaleMockStorage();

    const configError = getFirebaseConfigErrorMessage();
    setFirebaseConfigError(configError);
    if (configError) {
      setUserSession(null, null);
      setAuthInitialized(true);
      return;
    }

    let cancelled = false;
    let unsub: () => void = () => {};
    let pendingRedirectUid: string | null = null;
    let pendingGmailToken: string | null = null;

    consumePendingRedirectResult()
      .then((outcome) => {
        if (cancelled) return;
        if (outcome.profile && outcome.gmailAccessToken) {
          pendingRedirectUid = outcome.profile.uid;
          pendingGmailToken = outcome.gmailAccessToken;
        }
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof AuthFlowError && err.code !== 'REDIRECTING') {
          addToast({
            type: 'error',
            title: 'Google sign-in incomplete',
            description: err.message,
          });
        }
      })
      .finally(() => {
        if (cancelled) return;
        unsub = subscribeToAuthChanges((profile) => {
          let restoredToken: string | null | undefined;
          if (!profile) {
            restoredToken = null;
          } else if (pendingRedirectUid === profile.uid && pendingGmailToken) {
            restoredToken = pendingGmailToken;
            pendingRedirectUid = null;
            pendingGmailToken = null;
          } else {
            const session = readGmailSession(profile.uid);
            if (session) {
              restoredToken = session.accessToken;
            }
          }
          setUserSession(profile, restoredToken);
          setAuthInitialized(true);
          if (profile) {
            loadComplaints();
            void loadConsentStatus();
          }
        });
      });

    return () => {
      cancelled = true;
      unsub();
    };
  }, [
    setUserSession,
    setAuthInitialized,
    setFirebaseConfigError,
    loadComplaints,
    loadConsentStatus,
    addToast,
  ]);

  return null;
}
