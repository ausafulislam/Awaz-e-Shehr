'use client';

const GMAIL_SESSION_KEY_PREFIX = 'awaz_gmail_session_v1_';
export const GMAIL_TOKEN_TTL_MS = 55 * 60 * 1000;
const GMAIL_EXPIRY_BUFFER_MS = 30 * 1000;

export interface GmailSessionRecord {
  uid: string;
  accessToken: string;
  expiresAt: number;
}

let inMemoryFallback: GmailSessionRecord | null = null;

function getStorageKey(uid: string): string {
  return `${GMAIL_SESSION_KEY_PREFIX}${uid}`;
}

export function saveGmailSession(
  uid: string,
  accessToken: string,
  ttlMs: number = GMAIL_TOKEN_TTL_MS
): number {
  const expiresAt = Date.now() + Math.max(60_000, ttlMs);
  const record: GmailSessionRecord = {
    uid,
    accessToken,
    expiresAt,
  };
  inMemoryFallback = record;

  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.setItem(getStorageKey(uid), JSON.stringify(record));
    } catch {
      // Ignore sessionStorage restrictions; in-memory fallback stays active for this tab.
    }
  }

  return expiresAt;
}

export function readGmailSession(uid: string): GmailSessionRecord | null {
  if (!uid) return null;
  const now = Date.now();

  if (typeof window !== 'undefined') {
    try {
      const raw = window.sessionStorage.getItem(getStorageKey(uid));
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<GmailSessionRecord>;
        if (
          parsed.uid === uid &&
          typeof parsed.accessToken === 'string' &&
          parsed.accessToken.length > 0 &&
          typeof parsed.expiresAt === 'number' &&
          parsed.expiresAt > now + GMAIL_EXPIRY_BUFFER_MS
        ) {
          const valid: GmailSessionRecord = {
            uid: parsed.uid,
            accessToken: parsed.accessToken,
            expiresAt: parsed.expiresAt,
          };
          inMemoryFallback = valid;
          return valid;
        }
        window.sessionStorage.removeItem(getStorageKey(uid));
      }
    } catch {
      // Ignore malformed/restricted sessionStorage
    }
  }

  if (
    inMemoryFallback &&
    inMemoryFallback.uid === uid &&
    inMemoryFallback.expiresAt > now + GMAIL_EXPIRY_BUFFER_MS
  ) {
    return inMemoryFallback;
  }

  if (inMemoryFallback && inMemoryFallback.uid === uid) {
    inMemoryFallback = null;
  }
  return null;
}

export function clearGmailSession(uid?: string): void {
  if (!uid || inMemoryFallback?.uid === uid) {
    inMemoryFallback = null;
  }

  if (typeof window === 'undefined') return;
  try {
    if (uid) {
      window.sessionStorage.removeItem(getStorageKey(uid));
      return;
    }
    for (let i = window.sessionStorage.length - 1; i >= 0; i -= 1) {
      const key = window.sessionStorage.key(i);
      if (key && key.startsWith(GMAIL_SESSION_KEY_PREFIX)) {
        window.sessionStorage.removeItem(key);
      }
    }
  } catch {
    // Ignore sessionStorage restrictions
  }
}
