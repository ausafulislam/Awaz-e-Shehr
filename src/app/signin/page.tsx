'use client';

import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import { AlertCircle, ExternalLink } from 'lucide-react';
import { getDictionary } from '@/i18n';
import { proceedAfterConsent } from '@/lib/startIntakeFlow';
import { useAwazStore } from '@/store/useAwazStore';
import { AuthFlowError, type AuthErrorCode } from '@/services/realAuthService';

function SignInContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextIntent = searchParams.get('next');
  const reason = searchParams.get('reason');

  const language = useAwazStore((s) => s.language);
  const user = useAwazStore((s) => s.user);
  const useMocks = useAwazStore((s) => s.useMocks);
  const firebaseConfigError = useAwazStore((s) => s.firebaseConfigError);
  const signInWithGoogle = useAwazStore((s) => s.signInWithGoogle);
  const loadConsentStatus = useAwazStore((s) => s.loadConsentStatus);
  const setConsentModalOpen = useAwazStore((s) => s.setConsentModalOpen);
  const setTextMode = useAwazStore((s) => s.setTextMode);
  const addToast = useAwazStore((s) => s.addToast);

  const [loading, setLoading] = useState(false);
  const navigatingRef = useRef(false);
  const [authError, setAuthError] = useState<{ code: AuthErrorCode; message: string } | null>(
    reason === 'expired'
      ? {
          code: 'SESSION_EXPIRED',
          message: 'Your session expired. Please sign in with Google again to continue.',
        }
      : null
  );

  const t = getDictionary(language);

  const routeAfterSignIn = useCallback(async () => {
    if (navigatingRef.current) return;
    navigatingRef.current = true;
    try {
      if (nextIntent === 'text' || nextIntent === 'voice') {
        setTextMode(nextIntent === 'text');
        const accepted = await loadConsentStatus();
        if (!accepted) {
          router.replace('/');
          setConsentModalOpen(true);
          return;
        }
        await proceedAfterConsent(router);
        return;
      }
      if (nextIntent === 'diagnostics') {
        router.replace('/diagnostics');
        return;
      }
      router.replace('/');
    } finally {
      navigatingRef.current = false;
    }
  }, [loadConsentStatus, nextIntent, router, setConsentModalOpen, setTextMode]);

  useEffect(() => {
    if (!user) return;
    if (nextIntent === 'text' || nextIntent === 'voice' || nextIntent === 'diagnostics') {
      void routeAfterSignIn();
    }
  }, [user, nextIntent, routeAfterSignIn]);

  const handleGoogleSignIn = async (useRedirect = false) => {
    if (!useMocks && firebaseConfigError) {
      setAuthError({ code: 'CONFIG_MISSING', message: firebaseConfigError });
      return;
    }
    setAuthError(null);
    setLoading(true);
    try {
      const profile = await signInWithGoogle({ useRedirect });
      addToast({
        type: 'success',
        title: `Signed in as ${profile.displayName}`,
        description: profile.email,
      });
      await routeAfterSignIn();
      setLoading(false);
    } catch (err) {
      if (err instanceof AuthFlowError) {
        if (err.code === 'REDIRECTING') {
          return;
        }
        setAuthError({ code: err.code, message: err.message });
      } else {
        setAuthError({ code: 'CANCELLED', message: t.signin.cancelledError });
      }
      setLoading(false);
    }
  };

  const configBlocked = !useMocks && Boolean(firebaseConfigError);

  return (
    <main className="w-[92%] max-w-md mx-auto py-10 sm:py-16 flex-1 flex flex-col items-center justify-center">
      <div className="w-full rounded-[28px] bg-surface border border-white/[0.08] p-6 sm:p-8 flex flex-col items-center text-center gap-6 shadow-2xl">
        {/* 1. Logo / App name */}
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-surface-2 border border-white/10 flex items-center justify-center shrink-0">
            <svg className="w-5 h-5 text-primary" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M4 12H7L9.5 6L13 18L15.5 10L17.5 12H20"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <span className="font-heading text-lg font-semibold tracking-tight text-white">
            {t.appName}
          </span>
        </div>

        {/* 2. One short heading */}
        <h1 className="font-heading text-2xl sm:text-3xl font-light text-white">
          {t.signin.title}
        </h1>

        {/* Real error alerts (shown only when an error actually happens) */}
        {configBlocked && firebaseConfigError && (
          <div
            role="alert"
            className="w-full text-start rounded-2xl bg-emergency/15 border border-emergency p-4 flex items-start gap-3"
          >
            <AlertCircle className="w-5 h-5 text-emergency shrink-0 mt-0.5" />
            <div className="text-sm text-white">
              <p className="font-semibold text-emergency">Configuration Required</p>
              <p className="text-xs text-white/90 mt-1">{firebaseConfigError}</p>
            </div>
          </div>
        )}

        {authError && (
          <div
            role="alert"
            className="w-full text-start rounded-2xl bg-page border border-emergency/60 p-4 flex flex-col gap-3"
          >
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-emergency shrink-0 mt-0.5" />
              <div className="text-sm text-white">
                <p className="font-medium">
                  {authError.code === 'CONFIG_MISSING'
                    ? 'Firebase is not configured'
                    : authError.code === 'POPUP_BLOCKED'
                    ? 'Sign-in popup was blocked'
                    : authError.code === 'SESSION_EXPIRED'
                    ? 'Session expired'
                    : authError.code === 'GMAIL_SCOPE_REFUSED'
                    ? 'Gmail permission was declined'
                    : 'Sign-in not completed'}
                </p>
                <p className="text-xs text-secondary-text mt-1">{authError.message}</p>
              </div>
            </div>
            {authError.code === 'POPUP_BLOCKED' && (
              <button
                type="button"
                onClick={() => handleGoogleSignIn(true)}
                className="min-h-[44px] self-start px-4 py-2 rounded-full bg-surface-2 hover:bg-white/10 border border-white/15 text-xs font-medium text-primary inline-flex items-center gap-2 cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Continue with full-page redirect</span>
              </button>
            )}
          </div>
        )}

        {/* 3. Continue with Google button */}
        <motion.button
          type="button"
          disabled={loading || configBlocked}
          whileTap={{ scale: 0.97 }}
          onClick={() => handleGoogleSignIn(false)}
          className="min-h-[54px] w-full px-6 py-3.5 rounded-full bg-white hover:bg-white/90 text-on-primary font-semibold text-base inline-flex items-center justify-center gap-3 transition-shadow hover:shadow-[0_0_24px_rgba(255,255,255,0.2)] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
        >
          <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
            />
            <path
              fill="#FBBC05"
              d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
            />
          </svg>
          <span>{loading ? t.orbStates.connecting : t.signin.continueGoogle}</span>
        </motion.button>

        {/* 4. One short explanation line */}
        <p className="text-sm text-secondary-text leading-relaxed">
          {t.signin.plainExplanation}
        </p>
      </div>
    </main>
  );
}

export default function SignInPage() {
  return (
    <Suspense
      fallback={
        <div className="flex-1 flex items-center justify-center p-10 text-secondary-text">
          Loading...
        </div>
      }
    >
      <SignInContent />
    </Suspense>
  );
}
