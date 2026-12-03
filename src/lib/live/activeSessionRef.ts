'use client';

import type { GeminiLiveVoiceSession } from './geminiLiveClient';

let activeLiveSession: GeminiLiveVoiceSession | null = null;

export function getActiveLiveSession(): GeminiLiveVoiceSession | null {
  return activeLiveSession;
}

export function setActiveLiveSession(session: GeminiLiveVoiceSession | null): void {
  activeLiveSession = session;
}

export function closeActiveLiveSession(): void {
  if (activeLiveSession) {
    try {
      activeLiveSession.close();
    } catch {
      // ignore teardown errors
    }
    activeLiveSession = null;
  }
}

export function notifyActiveLiveSessionOutcome(plainText: string): void {
  if (activeLiveSession) {
    activeLiveSession.sendOutcomeNotice(plainText);
  }
}
