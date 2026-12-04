/**
 * Server-side environment inspection helpers.
 * Never throws at import time so builds succeed without runtime secrets.
 */

export function isMocksForced(): boolean {
  return process.env.NEXT_PUBLIC_USE_MOCKS === 'true';
}

export function getMissingFirebaseAdminVars(): string[] {
  const missing: string[] = [];
  if (!process.env.FIREBASE_PROJECT_ID?.trim()) missing.push('FIREBASE_PROJECT_ID');
  if (!process.env.FIREBASE_CLIENT_EMAIL?.trim()) missing.push('FIREBASE_CLIENT_EMAIL');
  if (!process.env.FIREBASE_PRIVATE_KEY?.trim()) missing.push('FIREBASE_PRIVATE_KEY');
  return missing;
}

export function isFirebaseAdminConfigured(): boolean {
  return getMissingFirebaseAdminVars().length === 0;
}

export function getMissingFirebaseClientVarsServer(): string[] {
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

export function isFirebaseClientConfigured(): boolean {
  return getMissingFirebaseClientVarsServer().length === 0;
}

export function getMissingGeminiVars(): string[] {
  return process.env.GEMINI_API_KEY?.trim() ? [] : ['GEMINI_API_KEY'];
}

export function isGeminiConfigured(): boolean {
  return getMissingGeminiVars().length === 0;
}

export function getGeminiLiveModels(): { primary: string; fallback: string } {
  return {
    primary: process.env.GEMINI_LIVE_MODEL?.trim() || 'gemini-3.8-live',
    fallback: process.env.GEMINI_LIVE_MODEL_FALLBACK?.trim() || 'gemini-3.1-flash-live-preview',
  };
}

export function getGeminiTextModels(): { primary: string; fallback: string } {
  return {
    primary: process.env.GEMINI_TEXT_MODEL?.trim() || 'gemini-3.5-flash-lite',
    fallback: 'gemini-flash-lite-latest',
  };
}

export interface ServerEnvStatusItem {
  name: string;
  required: boolean;
  present: boolean;
}

/**
 * Boolean presence status ONLY for server-only environment variables.
 * Never returns values, lengths, or secrets.
 */
export function getServerEnvPresenceStatus(): ServerEnvStatusItem[] {
  return [
    { name: 'GEMINI_API_KEY', required: true, present: Boolean(process.env.GEMINI_API_KEY?.trim()) },
    { name: 'GEMINI_LIVE_MODEL', required: false, present: Boolean(process.env.GEMINI_LIVE_MODEL?.trim()) },
    {
      name: 'GEMINI_LIVE_MODEL_FALLBACK',
      required: false,
      present: Boolean(process.env.GEMINI_LIVE_MODEL_FALLBACK?.trim()),
    },
    { name: 'GEMINI_TEXT_MODEL', required: false, present: Boolean(process.env.GEMINI_TEXT_MODEL?.trim()) },
    { name: 'FIREBASE_PROJECT_ID', required: true, present: Boolean(process.env.FIREBASE_PROJECT_ID?.trim()) },
    { name: 'FIREBASE_CLIENT_EMAIL', required: true, present: Boolean(process.env.FIREBASE_CLIENT_EMAIL?.trim()) },
    { name: 'FIREBASE_PRIVATE_KEY', required: true, present: Boolean(process.env.FIREBASE_PRIVATE_KEY?.trim()) },
    { name: 'APPROVAL_SECRET', required: true, present: Boolean(process.env.APPROVAL_SECRET?.trim()) },
    { name: 'ALLOWED_ORIGINS', required: false, present: Boolean(process.env.ALLOWED_ORIGINS?.trim()) },
  ];
}
