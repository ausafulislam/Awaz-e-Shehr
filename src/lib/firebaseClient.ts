'use client';

import { getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';

export interface ClientEnvItem {
  name: string;
  required: boolean;
  present: boolean;
}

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

/**
 * Mock mode is active ONLY when NEXT_PUBLIC_USE_MOCKS === "true".
 * Missing credentials NEVER enable mock mode.
 */
export function isUseMocksEnabled(): boolean {
  return process.env.NEXT_PUBLIC_USE_MOCKS === 'true';
}

export function isDemoModeEnabled(): boolean {
  return process.env.NEXT_PUBLIC_DEMO_MODE === 'true';
}

/**
 * Returns the exact NAMES (never values) of any missing required Firebase client env vars.
 * Uses static process.env.NEXT_PUBLIC_* references so Next.js inlines them in browser bundles.
 */
export function getMissingFirebaseClientVars(): string[] {
  const missing: string[] = [];
  if (!process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim()) {
    missing.push('NEXT_PUBLIC_FIREBASE_API_KEY');
  }
  if (!process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN?.trim()) {
    missing.push('NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN');
  }
  if (!process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim()) {
    missing.push('NEXT_PUBLIC_FIREBASE_PROJECT_ID');
  }
  if (!process.env.NEXT_PUBLIC_FIREBASE_APP_ID?.trim()) {
    missing.push('NEXT_PUBLIC_FIREBASE_APP_ID');
  }
  return missing;
}

export function getFirebaseConfigErrorMessage(): string | null {
  if (isUseMocksEnabled()) return null;
  const missing = getMissingFirebaseClientVars();
  if (missing.length === 0) return null;
  return `Firebase is not configured. Missing: ${missing.join(', ')}`;
}

export function isFirebaseBrowserConfigured(): boolean {
  return getMissingFirebaseClientVars().length === 0;
}

export function getPublicFirebaseAuthDomain(): string {
  return process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN?.trim() || 'missing';
}

/**
 * Returns boolean presence only (no values/secrets) for all client-visible NEXT_PUBLIC_ vars.
 * Uses strictly static process.env.NEXT_PUBLIC_* expressions.
 */
export function getClientBundleEnvStatus(): ClientEnvItem[] {
  return [
    {
      name: 'NEXT_PUBLIC_FIREBASE_API_KEY',
      required: true,
      present: Boolean(process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim()),
    },
    {
      name: 'NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN',
      required: true,
      present: Boolean(process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN?.trim()),
    },
    {
      name: 'NEXT_PUBLIC_FIREBASE_PROJECT_ID',
      required: true,
      present: Boolean(process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim()),
    },
    {
      name: 'NEXT_PUBLIC_FIREBASE_APP_ID',
      required: true,
      present: Boolean(process.env.NEXT_PUBLIC_FIREBASE_APP_ID?.trim()),
    },
    {
      name: 'NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET',
      required: false,
      present: Boolean(process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET?.trim()),
    },
    {
      name: 'NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID',
      required: false,
      present: Boolean(process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID?.trim()),
    },
    {
      name: 'NEXT_PUBLIC_APP_URL',
      required: false,
      present: Boolean(process.env.NEXT_PUBLIC_APP_URL?.trim()),
    },
    {
      name: 'NEXT_PUBLIC_DEMO_MODE',
      required: false,
      present: Boolean(process.env.NEXT_PUBLIC_DEMO_MODE?.trim()),
    },
    {
      name: 'NEXT_PUBLIC_USE_MOCKS',
      required: false,
      present: Boolean(process.env.NEXT_PUBLIC_USE_MOCKS?.trim()),
    },
  ];
}

let cachedClientApp: FirebaseApp | null = null;

export function getClientFirebaseApp(): FirebaseApp | null {
  if (typeof window === 'undefined') return null;
  if (isUseMocksEnabled()) return null;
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
