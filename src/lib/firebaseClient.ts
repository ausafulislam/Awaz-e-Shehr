'use client';

import { getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';

function readPublicFirebaseConfig() {
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim() || '';
  const authDomain = process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN?.trim() || '';
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() || '';
  const appId = process.env.NEXT_PUBLIC_FIREBASE_APP_ID?.trim() || '';
  const storageBucket = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET?.trim() || undefined;
  const messagingSenderId = process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID?.trim() || undefined;

  return {
    apiKey,
    authDomain,
    projectId,
    appId,
    storageBucket,
    messagingSenderId,
  };
}

export function isUseMocksEnabled(): boolean {
  return process.env.NEXT_PUBLIC_USE_MOCKS === 'true';
}

export function isFirebaseBrowserConfigured(): boolean {
  if (isUseMocksEnabled()) return false;
  const cfg = readPublicFirebaseConfig();
  return Boolean(cfg.apiKey && cfg.authDomain && cfg.projectId && cfg.appId);
}

let cachedClientApp: FirebaseApp | null = null;

export function getClientFirebaseApp(): FirebaseApp | null {
  if (typeof window === 'undefined') return null;
  if (!isFirebaseBrowserConfigured()) return null;
  if (cachedClientApp) return cachedClientApp;

  const existing = getApps();
  if (existing.length > 0) {
    cachedClientApp = existing[0];
    return cachedClientApp;
  }

  cachedClientApp = initializeApp(readPublicFirebaseConfig());
  return cachedClientApp;
}

export function getClientAuth(): Auth | null {
  const app = getClientFirebaseApp();
  return app ? getAuth(app) : null;
}

/**
 * Fetches a fresh Firebase ID token for the currently signed-in user.
 */
export async function getFreshIdToken(forceRefresh = false): Promise<string | null> {
  const auth = getClientAuth();
  if (!auth?.currentUser) return null;
  try {
    return await auth.currentUser.getIdToken(forceRefresh);
  } catch {
    return null;
  }
}
