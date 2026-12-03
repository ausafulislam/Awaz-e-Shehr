'use client';

import { useEffect } from 'react';
import { isFirebaseBrowserConfigured } from '@/lib/firebaseClient';
import {
  AuthFlowError,
  consumePendingRedirectResult,
  subscribeToAuthChanges,
} from '@/services/realAuthService';
import { useAwazStore } from '@/store/useAwazStore';

export function AuthSessionBootstrap() {
  const setUserSession = useAwazStore((s) => s.setUserSession);
  const setAuthInitialized = useAwazStore((s) => s.setAuthInitialized);
  const setUsingMockFallback = useAwazStore((s) => s.setUsingMockFallback);
  const loadComplaints = useAwazStore((s) => s.loadComplaints);
  const addToast = useAwazStore((s) => s.addToast);

  useEffect(() => {
    const configured = isFirebaseBrowserConfigured();
    setUsingMockFallback(!configured);

    if (!configured) {
      setAuthInitialized(true);
      return;
    }

    let unsub: () => void = () => {};

    consumePendingRedirectResult()
      .then((outcome) => {
        if (outcome.profile) {
          setUserSession(outcome.profile, outcome.gmailAccessToken);
          loadComplaints();
        }
      })
      .catch((err) => {
        if (err instanceof AuthFlowError) {
          addToast({
            type: 'error',
            title: 'Google sign-in incomplete',
            description: err.message,
          });
        }
      })
      .finally(() => {
        unsub = subscribeToAuthChanges((profile) => {
          setUserSession(profile);
          setAuthInitialized(true);
          if (profile) {
            loadComplaints();
          }
        });
      });

    return () => {
      unsub();
    };
  }, [setUserSession, setAuthInitialized, setUsingMockFallback, loadComplaints, addToast]);

  return null;
}
