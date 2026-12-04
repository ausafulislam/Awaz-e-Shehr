'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  History,
  Home,
  Info,
  LogOut,
  Mic,
  Settings,
  SlidersHorizontal,
  WifiOff,
  X,
} from 'lucide-react';
import { getDictionary } from '@/i18n';
import { useAwazStore } from '@/store/useAwazStore';
import type { UserProfile } from '@/types/awaz';
import { TopographicBackground } from './TopographicBackground';

function UserAvatar({
  user,
  sizeClass = 'w-8 h-8 text-xs',
}: {
  user: UserProfile;
  sizeClass?: string;
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const showPhoto = Boolean(user.photoURL && failedUrl !== user.photoURL);

  if (showPhoto && user.photoURL) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={user.photoURL}
        alt={user.displayName}
        referrerPolicy="no-referrer"
        onError={() => setFailedUrl(user.photoURL ?? null)}
        className={`${sizeClass} rounded-full object-cover shrink-0 border border-primary/40`}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`${sizeClass} rounded-full bg-primary text-on-primary font-semibold flex items-center justify-center shrink-0`}
    >
      {user.initials}
    </span>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();

  const language = useAwazStore((s) => s.language);
  const setLanguage = useAwazStore((s) => s.setLanguage);
  const reduceMotion = useAwazStore((s) => s.reduceMotion);
  const demoMode = useAwazStore((s) => s.demoMode);
  const useMocks = useAwazStore((s) => s.useMocks);
  const firebaseConfigError = useAwazStore((s) => s.firebaseConfigError);
  const user = useAwazStore((s) => s.user);
  const signOut = useAwazStore((s) => s.signOut);
  const isOffline = useAwazStore((s) => s.isOffline);
  const setIsOffline = useAwazStore((s) => s.setIsOffline);
  const toasts = useAwazStore((s) => s.toasts);
  const removeToast = useAwazStore((s) => s.removeToast);
  const demoControlsOpen = useAwazStore((s) => s.demoControlsOpen);
  const setDemoControlsOpen = useAwazStore((s) => s.setDemoControlsOpen);

  const isVoiceRoute = pathname === '/voice';
  const isRtl = language === 'ur';

  const [accountMenuPath, setAccountMenuPath] = useState<string | null>(null);
  const accountMenuOpen = accountMenuPath === pathname && Boolean(user) && !isVoiceRoute;
  const accountMenuContainerRef = useRef<HTMLDivElement | null>(null);
  const avatarButtonRef = useRef<HTMLButtonElement | null>(null);

  const t = getDictionary(language);

  // Sync HTML dir, lang, and reduce-motion class
  useEffect(() => {
    document.documentElement.dir = isRtl ? 'rtl' : 'ltr';
    document.documentElement.lang = language;
    if (reduceMotion) {
      document.documentElement.classList.add('reduce-motion-active');
    } else {
      document.documentElement.classList.remove('reduce-motion-active');
    }
  }, [isRtl, language, reduceMotion]);

  // Listen to browser online/offline events + Ctrl+Shift+D shortcut for Demo Controls
  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        setDemoControlsOpen(!useAwazStore.getState().demoControlsOpen);
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [setIsOffline, setDemoControlsOpen]);

  // Close mobile account popover on outside tap or Escape
  useEffect(() => {
    if (!accountMenuOpen) return;

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (accountMenuContainerRef.current && target && !accountMenuContainerRef.current.contains(target)) {
        setAccountMenuPath(null);
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setAccountMenuPath(null);
        avatarButtonRef.current?.focus();
      }
    };

    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [accountMenuOpen]);

  const navItems = [
    { href: '/', label: t.nav.home, icon: Home },
    { href: '/complaints', label: t.nav.complaints, icon: History },
    { href: '/help', label: t.nav.help, icon: HelpCircle },
    { href: '/settings', label: t.nav.settings, icon: Settings },
  ];

  const handleSignOut = async () => {
    setAccountMenuPath(null);
    await signOut();
    router.push('/');
  };

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className={`min-h-[100dvh] w-full bg-page text-white flex flex-col relative overflow-x-hidden ${
        isRtl ? 'font-urdu' : ''
      }`}
    >
      <TopographicBackground />

      {/* Offline Banner */}
      <AnimatePresence>
        {isOffline && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            role="status"
            className="relative z-40 w-full bg-emergency text-on-emergency px-4 py-2.5 text-center text-sm font-medium flex items-center justify-center gap-2"
          >
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>{t.system.offlineBanner}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MOCK MODE Banner (only when NEXT_PUBLIC_USE_MOCKS === "true") */}
      {useMocks && (
        <div
          role="status"
          className="relative z-40 w-full bg-lavender text-on-lavender px-4 py-2 text-center text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 border-b border-black/15"
        >
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>
            MOCK MODE — Using local simulated auth, AI, and sample data (NEXT_PUBLIC_USE_MOCKS=true)
          </span>
        </div>
      )}

      {/* Firebase Config Error Banner (when mock mode is off and Firebase config is incomplete) */}
      {!useMocks && firebaseConfigError && (
        <div
          role="alert"
          className="relative z-40 w-full bg-emergency text-on-emergency px-4 py-2.5 text-center text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 border-b border-black/15"
        >
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{firebaseConfigError}</span>
        </div>
      )}

      {/* Demo Mode Banner (appears on every screen when NEXT_PUBLIC_DEMO_MODE === "true") */}
      {demoMode && (
        <div className="relative z-30 w-full bg-surface border-b border-white/[0.08] px-3 sm:px-4 py-2 text-xs text-secondary-text">
          <div className="w-[92%] max-w-[1340px] mx-auto flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="inline-block w-2 h-2 rounded-full bg-primary shrink-0" />
              <span className="leading-snug">{t.demoBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setDemoControlsOpen(!demoControlsOpen)}
              className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-2 hover:bg-white/10 text-white border border-white/10 transition-colors cursor-pointer shrink-0"
              aria-label="Toggle Demo Controls"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-primary" />
              <span>Demo Controls</span>
              <span className="hidden sm:inline text-[10px] text-secondary-text">(Ctrl+Shift+D)</span>
            </button>
          </div>
        </div>
      )}

      {/* Top Navigation Bar (hidden on /voice which uses its own minimal header) */}
      {!isVoiceRoute && (
        <header className="relative z-30 w-full border-b border-white/[0.08] bg-page/80 backdrop-blur-md pt-[env(safe-area-inset-top)]">
          <div className="w-[92%] max-w-[1340px] mx-auto py-3.5 flex items-center justify-between gap-2 sm:gap-3">
            {/* Logo mark + Awaz-e-Shehr ONLY */}
            <Link
              href="/"
              className="flex items-center gap-2.5 sm:gap-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary rounded-full pr-2 min-w-0"
            >
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-surface border border-white/10 flex items-center justify-center shrink-0">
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
              <span className="font-heading text-base sm:text-lg font-semibold tracking-tight text-white truncate">
                {t.appName}
              </span>
            </Link>

            {/* Desktop Inline Navigation (lg+) */}
            <nav aria-label="Primary" className="hidden lg:flex items-center gap-4">
              {navItems.map((item) => {
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`text-sm font-medium transition-colors px-3 py-1.5 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                      active
                        ? 'text-on-primary bg-primary'
                        : 'text-secondary-text hover:text-white hover:bg-surface'
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
              <Link
                href="/voice"
                className="inline-flex items-center gap-1.5 text-sm font-medium px-3.5 py-1.5 rounded-full border border-primary/40 text-primary hover:bg-primary/10 transition-colors"
              >
                <Mic className="w-4 h-4" />
                <span>{t.nav.voice}</span>
              </Link>
            </nav>

            {/* Right Controls: Language Switcher + Account */}
            <div className="flex items-center gap-2 shrink-0">
              <div
                className="flex items-center bg-surface border border-white/[0.08] rounded-full p-0.5 sm:p-1"
                role="group"
                aria-label="Language selector"
              >
                <button
                  type="button"
                  onClick={() => setLanguage('en')}
                  className={`min-h-[36px] px-2.5 sm:px-3 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                    language === 'en'
                      ? 'bg-primary text-on-primary'
                      : 'text-secondary-text hover:text-white'
                  }`}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => setLanguage('ur')}
                  className={`min-h-[36px] px-2.5 sm:px-3 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                    language === 'ur'
                      ? 'bg-primary text-on-primary'
                      : 'text-secondary-text hover:text-white'
                  }`}
                >
                  اردو
                </button>
              </div>

              {/* Mobile / Tablet (< lg) Compact Account Avatar Popover or Sign-in */}
              <div ref={accountMenuContainerRef} className="relative lg:hidden">
                {user ? (
                  <>
                    <button
                      ref={avatarButtonRef}
                      type="button"
                      onClick={() =>
                        setAccountMenuPath(accountMenuOpen ? null : pathname)
                      }
                      aria-label={user.displayName}
                      aria-expanded={accountMenuOpen}
                      aria-haspopup="dialog"
                      className="min-w-[48px] min-h-[48px] w-12 h-12 rounded-full bg-surface hover:bg-surface-2 border border-primary/40 flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-primary"
                    >
                      <UserAvatar user={user} sizeClass="w-8 h-8 text-xs" />
                    </button>

                    <AnimatePresence>
                      {accountMenuOpen && (
                        <motion.div
                          initial={{ opacity: 0, y: -6, scale: 0.97 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: -6, scale: 0.97 }}
                          transition={{ duration: reduceMotion ? 0.08 : 0.16 }}
                          role="dialog"
                          aria-label={user.displayName}
                          className="absolute end-0 mt-2 w-64 max-w-[calc(100vw-2rem)] rounded-[20px] bg-surface border border-white/[0.12] p-4 shadow-2xl z-50 flex flex-col gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <UserAvatar user={user} sizeClass="w-10 h-10 text-sm" />
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-semibold text-white truncate">
                                {user.displayName}
                              </p>
                              <p className="text-xs text-secondary-text truncate">
                                {user.email}
                              </p>
                            </div>
                          </div>

                          <div className="pt-2 border-t border-white/[0.08]">
                            <button
                              type="button"
                              onClick={handleSignOut}
                              className="min-h-[48px] w-full px-4 py-2.5 rounded-full bg-emergency/15 hover:bg-emergency/25 border border-emergency/35 text-emergency text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
                            >
                              <LogOut className="w-4 h-4 shrink-0" />
                              <span>{t.nav.signOut}</span>
                            </button>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </>
                ) : (
                  <Link
                    href="/signin"
                    className="min-h-[44px] inline-flex items-center px-3.5 py-2 rounded-full bg-surface hover:bg-surface-2 border border-white/10 text-xs font-medium text-white transition-colors whitespace-nowrap"
                  >
                    {t.nav.signIn}
                  </Link>
                )}
              </div>

              {/* Desktop (lg+) User Profile Link + Sign out / Sign in */}
              {user ? (
                <div className="hidden lg:flex items-center gap-2">
                  <Link
                    href="/settings"
                    className="min-h-[44px] flex items-center gap-2 px-3 py-1.5 rounded-full bg-surface border border-primary/40 hover:bg-surface-2 transition-colors"
                    aria-label={user.displayName}
                  >
                    <UserAvatar user={user} sizeClass="w-6 h-6 text-xs" />
                    <span className="hidden xl:inline text-xs font-medium text-white max-w-[140px] truncate">
                      {user.displayName}
                    </span>
                  </Link>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    aria-label={t.nav.signOut}
                    className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-surface border border-white/[0.08] text-secondary-text hover:text-emergency hover:border-emergency/40 transition-colors cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <Link
                  href="/signin"
                  className="hidden lg:inline-flex min-h-[44px] items-center gap-2 px-4 py-2 rounded-full bg-surface hover:bg-surface-2 border border-white/10 text-xs sm:text-sm font-medium text-white transition-colors"
                >
                  {t.nav.signIn}
                </Link>
              )}
            </div>
          </div>
        </header>
      )}

      {/* Main Content with Smooth Page Transition */}
      <div
        key={pathname}
        className={`relative z-10 flex-1 flex flex-col animate-page-enter ${
          !isVoiceRoute ? 'pb-24 lg:pb-0' : ''
        }`}
      >
        {children}
      </div>

      {/* Independence Trust Footer (Desktop + Mobile non-voice) */}
      {!isVoiceRoute && (
        <footer className="relative z-10 w-full border-t border-white/[0.08] py-5 px-4 mb-16 lg:mb-0">
          <div className="w-[92%] max-w-[1340px] mx-auto flex flex-wrap items-center justify-between gap-3 text-xs text-secondary-text">
            <p>{t.independentNotice}</p>
            <p className="text-emergency font-medium">{t.emergencyNote}</p>
          </div>
        </footer>
      )}

      {/* Mobile / Tablet Bottom Navigation (Hidden on /voice and lg+) */}
      {!isVoiceRoute && (
        <nav
          aria-label="Mobile navigation"
          className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-page/95 backdrop-blur-lg border-t border-white/[0.08] px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
        >
          <div className="grid grid-cols-4 gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={`min-h-[48px] flex flex-col items-center justify-center gap-1 rounded-2xl transition-colors ${
                    active ? 'text-primary bg-primary/10' : 'text-secondary-text hover:text-white'
                  }`}
                >
                  <Icon className="w-5 h-5" aria-hidden="true" />
                  <span className="text-[11px] font-medium truncate max-w-full px-1">
                    {item.label}
                  </span>
                </Link>
              );
            })}
          </div>
        </nav>
      )}

      {/* Toasts Container */}
      <div
        className="fixed bottom-24 lg:bottom-6 end-4 z-[60] flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)] pointer-events-none"
        aria-live="polite"
      >
        <AnimatePresence>
          {toasts.map((toast) => (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              className={`pointer-events-auto rounded-2xl border p-4 bg-surface shadow-xl flex items-start gap-3 ${
                toast.type === 'error'
                  ? 'border-emergency/60'
                  : toast.type === 'success'
                  ? 'border-primary/50'
                  : 'border-white/10'
              }`}
            >
              {toast.type === 'error' ? (
                <AlertTriangle className="w-5 h-5 text-emergency shrink-0 mt-0.5" />
              ) : toast.type === 'success' ? (
                <CheckCircle2 className="w-5 h-5 text-primary shrink-0 mt-0.5" />
              ) : (
                <Info className="w-5 h-5 text-lavender shrink-0 mt-0.5" />
              )}
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-white">{toast.title}</p>
                {toast.description && (
                  <p className="text-xs text-secondary-text mt-0.5">{toast.description}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => removeToast(toast.id)}
                aria-label="Close notification"
                className="text-secondary-text hover:text-white p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}
