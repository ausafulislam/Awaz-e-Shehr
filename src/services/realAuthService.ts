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
import { clearGmailSession, saveGmailSession } from '@/lib/gmailSession';
import {
  getClientAuth,
  getFirebaseConfigErrorMessage,
  isFirebaseBrowserConfigured,
  isUseMocksEnabled,
} from '@/lib/firebaseClient';
import type { UserProfile } from '@/types/awaz';
import type { IAuthService } from './interfaces';

const GMAIL_COMPOSE_SCOPE = 'https://www.googleapis.com/auth/gmail.compose';

function buildGoogleProvider(options?: {
  loginHint?: string | null;
  forceConsent?: boolean;
}): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  provider.addScope('openid');
  provider.addScope('email');
  provider.addScope('profile');
  provider.addScope(GMAIL_COMPOSE_SCOPE);
  provider.setCustomParameters({
    prompt: options?.forceConsent ? 'select_account consent' : 'select_account',
    include_granted_scopes: 'true',
    ...(options?.loginHint ? { login_hint: options.loginHint } : {}),
  });
  return provider;
}

export type AuthErrorCode =
  | 'CONFIG_MISSING'
  | 'POPUP_BLOCKED'
  | 'REDIRECTING'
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
    photoURL: fbUser.photoURL ?? null,
    gmailConnected,
  };
}

function isMobileBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
}

function shouldFallbackToRedirect(err: unknown): boolean {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code: unknown }).code)
      : '';
  if (code === 'auth/popup-blocked') return true;
  if (
    isMobileBrowser() &&
    (code === 'auth/operation-not-supported-in-this-environment' ||
      code === 'auth/web-storage-unsupported')
  ) {
    return true;
  }
  return false;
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

function requireRealClientAuth() {
  if (isUseMocksEnabled()) {
    throw new AuthFlowError('AUTH_FAILED', 'Real Firebase auth was called while mock mode is enabled.');
  }
  if (!isFirebaseBrowserConfigured()) {
    throw new AuthFlowError(
      'CONFIG_MISSING',
      getFirebaseConfigErrorMessage() || 'Firebase is not configured.'
    );
  }
  const auth = getClientAuth();
  if (!auth) {
    throw new AuthFlowError(
      'CONFIG_MISSING',
      getFirebaseConfigErrorMessage() || 'Firebase Auth failed to initialize in the browser.'
    );
  }
  return auth;
}

export interface AuthRedirectOutcome {
  profile: UserProfile | null;
  gmailAccessToken: string | null;
}

export async function consumePendingRedirectResult(): Promise<AuthRedirectOutcome> {
  if (isUseMocksEnabled() || !isFirebaseBrowserConfigured()) {
    return { profile: null, gmailAccessToken: null };
  }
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
      if (gmailConnected) {
        saveGmailSession(result.user.uid, accessToken);
      }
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
  if (isUseMocksEnabled() || !isFirebaseBrowserConfigured()) {
    return () => {};
  }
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
    const auth = requireRealClientAuth();
    const provider = buildGoogleProvider({ forceConsent: false });

    if (options?.useRedirect) {
      await signInWithRedirect(auth, provider);
      throw new AuthFlowError('REDIRECTING', 'Redirecting to Google sign-in...');
    }

    try {
      const result = await signInWithPopup(auth, provider);
      const cred = GoogleAuthProvider.credentialFromResult(result);
      const accessToken = cred?.accessToken ?? null;
      let gmailConnected = false;
      if (accessToken) {
        gmailConnected = await verifyGmailComposeScope(accessToken);
        if (gmailConnected) {
          saveGmailSession(result.user.uid, accessToken);
        }
      }
      // Sign-in always succeeds even if the user unchecked the Gmail permission box
      return mapFirebaseUser(result.user, gmailConnected);
    } catch (err) {
      if (shouldFallbackToRedirect(err)) {
        await signInWithRedirect(auth, provider);
        throw new AuthFlowError('REDIRECTING', 'Redirecting to Google sign-in...');
      }
      throw mapFirebaseAuthError(err);
    }
  },

  async signOut(): Promise<void> {
    clearGmailSession();
    if (isUseMocksEnabled() || !isFirebaseBrowserConfigured()) return;
    const auth = getClientAuth();
    if (!auth) return;
    await firebaseSignOut(auth);
  },

  async disconnectGmail(): Promise<void> {
    const auth = getClientAuth();
    clearGmailSession(auth?.currentUser?.uid);
  },

  async connectGmail(options?: { useRedirect?: boolean }): Promise<{
    connected: boolean;
    accessToken: string | null;
  }> {
    const auth = requireRealClientAuth();

    const currentUser = auth.currentUser;
    if (!currentUser) {
      throw new AuthFlowError('SESSION_EXPIRED', 'Please sign in with Google first.');
    }

    const provider = buildGoogleProvider({
      loginHint: currentUser.email,
      forceConsent: true,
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
        clearGmailSession(currentUser.uid);
        throw new AuthFlowError(
          'GMAIL_SCOPE_REFUSED',
          'Google sign-in succeeded, but Gmail permission was not granted. You can still use WhatsApp or copy the report.'
        );
      }

      const hasComposeScope = await verifyGmailComposeScope(accessToken);
      if (!hasComposeScope) {
        clearGmailSession(currentUser.uid);
        throw new AuthFlowError(
          'GMAIL_SCOPE_REFUSED',
          'Gmail compose permission was declined. Check the Gmail box on Google consent to send from Gmail, or use WhatsApp instead.'
        );
      }

      saveGmailSession(currentUser.uid, accessToken);
      return { connected: true, accessToken };
    } catch (err) {
      if (err instanceof AuthFlowError) throw err;
      if (shouldFallbackToRedirect(err)) {
        await reauthenticateWithRedirect(currentUser, provider);
        return { connected: false, accessToken: null };
      }
      const mapped = mapFirebaseAuthError(err);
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
