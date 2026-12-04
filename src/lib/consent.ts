export const VOICE_PRIVACY_CONSENT_TYPE = 'voice_privacy' as const;
export const VOICE_PRIVACY_CONSENT_VERSION = '1' as const;

export function getConsentStorageKey(uid: string): string {
  return `awaz_consent_v${VOICE_PRIVACY_CONSENT_VERSION}_${uid}`;
}

export function readLocalConsentCache(uid: string | null | undefined): boolean {
  if (!uid || typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(getConsentStorageKey(uid)) === '1';
  } catch {
    return false;
  }
}

export function writeLocalConsentCache(uid: string | null | undefined): void {
  if (!uid || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getConsentStorageKey(uid), '1');
  } catch {
    // Ignore storage access errors (private browsing / quota)
  }
}

export function clearLocalConsentCache(uid: string | null | undefined): void {
  if (!uid || typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(getConsentStorageKey(uid));
  } catch {
    // Ignore storage access errors
  }
}
