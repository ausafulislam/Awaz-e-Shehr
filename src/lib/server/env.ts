/**
 * Server-side environment inspection helpers.
 * Never throws at import time so builds succeed without runtime secrets.
 */

export function isMocksForced(): boolean {
  return process.env.NEXT_PUBLIC_USE_MOCKS === 'true';
}

export function isFirebaseAdminConfigured(): boolean {
  return Boolean(
    process.env.FIREBASE_PROJECT_ID?.trim() &&
      process.env.FIREBASE_CLIENT_EMAIL?.trim() &&
      process.env.FIREBASE_PRIVATE_KEY?.trim()
  );
}

export function isFirebaseClientConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim() &&
      process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN?.trim() &&
      process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() &&
      process.env.NEXT_PUBLIC_FIREBASE_APP_ID?.trim()
  );
}

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

export function getGeminiLiveModels(): { primary: string; fallback: string } {
  return {
    primary: process.env.GEMINI_LIVE_MODEL?.trim() || 'gemini-3.8-live',
    fallback: process.env.GEMINI_LIVE_MODEL_FALLBACK?.trim() || 'gemini-3.1-flash-live-preview',
  };
}
