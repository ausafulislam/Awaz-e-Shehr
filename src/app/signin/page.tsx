'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, ExternalLink, ShieldAlert, XCircle } from 'lucide-react';
import { getDictionary } from '@/i18n';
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
  const setConsentModalOpen = useAwazStore((s) => s.setConsentModalOpen);
  const setTextMode = useAwazStore((s) => s.setTextMode);
  const addToast = useAwazStore((s) => s.addToast);

  const [loading, setLoading] = useState(false);
  const [authError, setAuthError] = useState<{ code: AuthErrorCode; message: string } | null>(
    reason === 'expired'
      ? {
          code: 'SESSION_EXPIRED',
          message: 'Your session expired. Please sign in with Google again to continue.',
        }
      : null
  );

  const t = getDictionary(language);

  useEffect(() => {
    if (!user) return;
    if (nextIntent === 'text') {
      setTextMode(true);
      setConsentModalOpen(true);
      router.replace('/');
    } else if (nextIntent === 'voice') {
      setTextMode(false);
      setConsentModalOpen(true);
      router.replace('/');
    } else if (nextIntent === 'diagnostics') {
      router.replace('/diagnostics');
    }
  }, [user, nextIntent, router, setConsentModalOpen, setTextMode]);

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
      if (nextIntent === 'text') {
        setTextMode(true);
        setConsentModalOpen(true);
        router.push('/');
      } else if (nextIntent === 'voice') {
        setTextMode(false);
        setConsentModalOpen(true);
        router.push('/');
      } else if (nextIntent === 'diagnostics') {
        router.push('/diagnostics');
      } else {
        router.push('/');
      }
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
    <main className="w-[92%] max-w-4xl mx-auto py-10 sm:py-16 flex-1 flex flex-col items-center justify-center gap-8">
      <div className="text-center flex flex-col items-center gap-3 max-w-2xl">
        <h1 className="font-heading text-3xl sm:text-5xl font-light text-white">
          {t.signin.title}
        </h1>
        <p className="text-base sm:text-lg text-secondary-text">
          {t.signin.subtitle}
        </p>
      </div>

      {/* Main Auth Card */}
      <div className="w-full max-w-xl rounded-[28px] bg-surface border border-white/[0.08] p-6 sm:p-8 flex flex-col gap-6 shadow-2xl">
        {configBlocked && firebaseConfigError && (
          <div
            role="alert"
            className="rounded-2xl bg-emergency/15 border border-emergency p-4 flex items-start gap-3"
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
            className="rounded-2xl bg-page border border-emergency/60 p-4 flex flex-col gap-3"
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

        <p className="text-sm text-secondary-text text-center leading-relaxed">
          {t.signin.plainExplanation}
        </p>

        {/* Checklist: What we do & What we never do */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
          <div className="rounded-2xl bg-surface-2 border border-white/[0.08] p-4 flex flex-col gap-2.5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-primary">
              {t.signin.weDoTitle}
            </h2>
            <ul className="flex flex-col gap-2">
              {t.signin.weDoList.map((item) => (
                <li key={item} className="flex items-start gap-2 text-xs text-white/90">
                  <CheckCircle2 className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl bg-surface-2 border border-white/[0.08] p-4 flex flex-col gap-2.5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-emergency">
              {t.signin.weDontTitle}
            </h2>
            <ul className="flex flex-col gap-2">
              {t.signin.weDontList.map((item) => (
                <li key={item} className="flex items-start gap-2 text-xs text-white/90">
                  <XCircle className="w-4 h-4 text-emergency shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* Preview Error States + Safety Reminder */}
      <div className="flex flex-wrap items-center justify-center gap-4">
        <button
          type="button"
          onClick={() =>
            setAuthError((v) =>
              v ? null : { code: 'POPUP_BLOCKED', message: t.signin.cancelledError }
            )
          }
          className="text-xs text-secondary-text hover:text-primary transition-colors cursor-pointer"
        >
          {t.signin.previewCancelled}
        </button>
        <span className="text-white/20">•</span>
        <span className="inline-flex items-center gap-1.5 text-xs text-emergency">
          <ShieldAlert className="w-3.5 h-3.5" />
          <span>{t.emergencyNote}</span>
        </span>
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
