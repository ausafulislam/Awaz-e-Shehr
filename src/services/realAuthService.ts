'use client';

import {
  GoogleAuthProvider,
  getRedirectResult,
  onAuthStateChanged,
  reauthenticateWithPopup,
  reauthenticateWithRedirect,
  signInWithPopup,
  signInWithRedirect,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import { getClientAuth, isFirebaseBrowserConfigured } from '@/lib/firebaseClient';
import type { UserProfile } from '@/types/awaz';
import type { IAuthService } from './interfaces';
import { mockAuthService } from './mockAuthService';

const GMAIL_COMPOSE_SCOPE = 'https://www.googleapis.com/auth/gmail.compose';

export type AuthErrorCode =
  | 'POPUP_BLOCKED'
  | 'CANCELLED'
  | 'GMAIL_SCOPE_REFUSED'
  | 'SESSION_EXPIRED'
  | 'AUTH_FAILED';

export class AuthFlowError extends Error {
  constructor(
    public code: AuthErrorCode,
    message: string
  ) {
    super(message);
  }
}

function toInitials(name: string | null, email: string | null): string {
  const source = (name || email || 'User').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function mapFirebaseUser(fbUser: User, gmailConnected = false): UserProfile {
  const displayName = fbUser.displayName || fbUser.email?.split('@')[0] || 'Karachi Resident';
  const email = fbUser.email || '';
  return {
    uid: fbUser.uid,
    displayName,
    email,
    initials: toInitials(fbUser.displayName, fbUser.email),
    gmailConnected,
  };
}

function isMobileBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
}

async function verifyGmailComposeScope(accessToken: string): Promise<boolean> {
  try {
    const res = await fetch(
      `https://www.googleapis.com/oauth2/v3/tokeninfo?access_token=${encodeURIComponent(accessToken)}`
    );
    if (!res.ok) return false;
    const data = (await res.json()) as { scope?: string };
    const scopes = (data.scope || '').split(/\s+/);
    return scopes.includes(GMAIL_COMPOSE_SCOPE);
  } catch {
    // If tokeninfo endpoint is unreachable, trust OAuth credential result and let Gmail API enforce scope
    return true;
  }
}

function mapFirebaseAuthError(err: unknown): AuthFlowError {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code: unknown }).code)
      : '';
  if (code === 'auth/popup-blocked') {
    return new AuthFlowError(
      'POPUP_BLOCKED',
      'Your browser blocked the Google sign-in popup. Please allow popups or continue with redirect.'
    );
  }
  if (
    code === 'auth/popup-closed-by-user' ||
    code === 'auth/cancelled-popup-request' ||
    code === 'auth/user-cancelled'
  ) {
    return new AuthFlowError(
      'CANCELLED',
      'Google sign-in was cancelled before completing.'
    );
  }
  if (code === 'auth/user-token-expired' || code === 'auth/requires-recent-login') {
    return new AuthFlowError(
      'SESSION_EXPIRED',
      'Your session expired. Please sign in again with Google.'
    );
  }
  return new AuthFlowError(
    'AUTH_FAILED',
    'Could not complete Google authentication. Please try again.'
  );
}

export interface AuthRedirectOutcome {
  profile: UserProfile | null;
  gmailAccessToken: string | null;
}

export async function consumePendingRedirectResult(): Promise<AuthRedirectOutcome> {
  const auth = getClientAuth();
  if (!auth) return { profile: null, gmailAccessToken: null };
  try {
    const result = await getRedirectResult(auth);
    if (!result) return { profile: null, gmailAccessToken: null };
    const cred = GoogleAuthProvider.credentialFromResult(result);
    const accessToken = cred?.accessToken ?? null;
    let gmailConnected = false;
    if (accessToken) {
      gmailConnected = await verifyGmailComposeScope(accessToken);
    }
    return {
      profile: mapFirebaseUser(result.user, gmailConnected),
      gmailAccessToken: gmailConnected ? accessToken : null,
    };
  } catch (err) {
    throw mapFirebaseAuthError(err);
  }
}

export function subscribeToAuthChanges(
  onUser: (profile: UserProfile | null) => void
): () => void {
  const auth = getClientAuth();
  if (!auth) {
    return () => {};
  }
  return onAuthStateChanged(auth, (fbUser) => {
    if (!fbUser) {
      onUser(null);
    } else {
      onUser(mapFirebaseUser(fbUser, false));
    }
  });
}

export const realAuthService: IAuthService = {
  async signInWithGoogle(options?: { useRedirect?: boolean }): Promise<UserProfile> {
    if (!isFirebaseBrowserConfigured()) {
      return mockAuthService.signInWithGoogle(options);
    }
    const auth = getClientAuth();
    if (!auth) {
      return mockAuthService.signInWithGoogle(options);
    }

    // Basic profile only on initial sign-in; Gmail scope is requested only when user selects Email
    const provider = new GoogleAuthProvider();
    provider.addScope('profile');
    provider.addScope('email');
    provider.setCustomParameters({ prompt: 'select_account' });

    if (options?.useRedirect) {
      await signInWithRedirect(auth, provider);
      // Navigation leaves the page on redirect
      throw new AuthFlowError('CANCELLED', 'Redirecting to Google sign-in...');
    }

    try {
      const result = await signInWithPopup(auth, provider);
      return mapFirebaseUser(result.user, false);
    } catch (err) {
      const mapped = mapFirebaseAuthError(err);
      if (mapped.code === 'POPUP_BLOCKED' && isMobileBrowser()) {
        await signInWithRedirect(auth, provider);
      }
      throw mapped;
    }
  },

  async signOut(): Promise<void> {
    if (!isFirebaseBrowserConfigured()) {
      return mockAuthService.signOut();
    }
    const auth = getClientAuth();
    if (!auth) return;
    await firebaseSignOut(auth);
  },

  async disconnectGmail(): Promise<void> {
    if (!isFirebaseBrowserConfigured()) {
      return mockAuthService.disconnectGmail();
    }
    // Token lives in Zustand memory only; clearing it in store disconnects Gmail locally.
  },

  async connectGmail(options?: { useRedirect?: boolean }): Promise<{
    connected: boolean;
    accessToken: string | null;
  }> {
    if (!isFirebaseBrowserConfigured()) {
      return mockAuthService.connectGmail(options);
    }
    const auth = getClientAuth();
    if (!auth) {
      return mockAuthService.connectGmail(options);
    }

    const currentUser = auth.currentUser;
    if (!currentUser) {
      throw new AuthFlowError('SESSION_EXPIRED', 'Please sign in with Google first.');
    }

    const provider = new GoogleAuthProvider();
    provider.addScope(GMAIL_COMPOSE_SCOPE);
    provider.setCustomParameters({
      prompt: 'consent',
      include_granted_scopes: 'true',
      ...(currentUser.email ? { login_hint: currentUser.email } : {}),
    });

    if (options?.useRedirect) {
      await reauthenticateWithRedirect(currentUser, provider);
      return { connected: false, accessToken: null };
    }

    try {
      const result = await reauthenticateWithPopup(currentUser, provider);
      const cred = GoogleAuthProvider.credentialFromResult(result);
      const accessToken = cred?.accessToken ?? null;
      if (!accessToken) {
        throw new AuthFlowError(
          'GMAIL_SCOPE_REFUSED',
          'Google sign-in succeeded, but Gmail permission was not granted. You can still use WhatsApp or copy the report.'
        );
      }

      const hasComposeScope = await verifyGmailComposeScope(accessToken);
      if (!hasComposeScope) {
        throw new AuthFlowError(
          'GMAIL_SCOPE_REFUSED',
          'Gmail compose permission was declined. Check the Gmail box on Google consent to send from Gmail, or use WhatsApp instead.'
        );
      }

      return { connected: true, accessToken };
    } catch (err) {
      if (err instanceof AuthFlowError) throw err;
      const mapped = mapFirebaseAuthError(err);
      if (mapped.code === 'POPUP_BLOCKED' && isMobileBrowser()) {
        await reauthenticateWithRedirect(currentUser, provider);
      }
      if (mapped.code === 'CANCELLED') {
        throw new AuthFlowError(
          'GMAIL_SCOPE_REFUSED',
          'Gmail permission prompt was closed. You can retry or use WhatsApp.'
        );
      }
      throw mapped;
    }
  },
};
