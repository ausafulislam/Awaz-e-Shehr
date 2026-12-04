'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  ArrowUpRight,
  Bolt,
  Download,
  History,
  Keyboard,
  Mic,
  ShieldAlert,
  X,
} from 'lucide-react';
import { AwazOrb } from '@/components/orb/AwazOrb';
import { getDictionary } from '@/i18n';
import { useAwazStore } from '@/store/useAwazStore';
import { formatPakistanTime } from '@/lib/hazard';
import { usePWAInstall } from '@/hooks/usePWAInstall';

export default function LandingPage() {
  const router = useRouter();
  const language = useAwazStore((s) => s.language);
  const setLanguage = useAwazStore((s) => s.setLanguage);
  const user = useAwazStore((s) => s.user);
  const consentAccepted = useAwazStore((s) => s.consentAccepted);
  const setConsentModalOpen = useAwazStore((s) => s.setConsentModalOpen);
  const setMicModalOpen = useAwazStore((s) => s.setMicModalOpen);
  const setTextMode = useAwazStore((s) => s.setTextMode);
  const complaints = useAwazStore((s) => s.complaints);
  const loadComplaints = useAwazStore((s) => s.loadComplaints);
  const isOffline = useAwazStore((s) => s.isOffline);
  const addToast = useAwazStore((s) => s.addToast);
  const {
    isStandalone,
    isIos,
    dismissed: pwaDismissed,
    promptInstall,
    dismiss: dismissPwaHint,
  } = usePWAInstall();

  const authInitialized = useAwazStore((s) => s.authInitialized);
  const useMocks = useAwazStore((s) => s.useMocks);
  const complaintsLoadedForUid = useAwazStore((s) => s.complaintsLoadedForUid);

  const [orbSize, setOrbSize] = useState(320);
  const t = getDictionary(language);

  useEffect(() => {
    if (!authInitialized) return;
    const targetUid = user?.uid || (useMocks ? 'demo-user-karachi-01' : null);
    if (targetUid && complaintsLoadedForUid !== targetUid) {
      loadComplaints();
    }
  }, [authInitialized, complaintsLoadedForUid, loadComplaints, useMocks, user?.uid]);

  useEffect(() => {
    const updateSize = () => {
      if (window.innerWidth < 640) setOrbSize(210);
      else if (window.innerWidth < 1024) setOrbSize(270);
      else setOrbSize(340);
    };
    updateSize();
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, []);

  const handleStartVoice = () => {
    if (isOffline) {
      addToast({ type: 'warning', title: t.system.offlineBanner });
      return;
    }
    setTextMode(false);
    if (!user) {
      router.push('/signin?next=voice');
      return;
    }
    if (!consentAccepted) {
      setConsentModalOpen(true);
      return;
    }
    setMicModalOpen(true);
  };

  const handleTypeInstead = () => {
    if (isOffline) {
      addToast({ type: 'warning', title: t.system.offlineBanner });
      return;
    }
    setTextMode(true);
    if (!user) {
      router.push('/signin?next=text');
      return;
    }
    if (!consentAccepted) {
      setConsentModalOpen(true);
      return;
    }
    router.push('/voice');
  };

  const recentPreview = complaints.slice(0, 2);

  return (
    <main className="w-[92%] max-w-[1340px] mx-auto py-6 sm:py-10 flex flex-col gap-10 sm:gap-14">
      {/* Hero Grid */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
        {/* Left Column: Copy, Language, Emergency Note, Primary CTA */}
        <div className="lg:col-span-7 flex flex-col gap-6 order-2 lg:order-1 min-w-0">
          <div className="flex flex-col gap-3">
            <p className="text-xs sm:text-sm font-medium uppercase tracking-[0.16em] text-primary">
              {t.tagline}
            </p>
            <h1 className="font-heading text-3xl sm:text-5xl font-light tracking-tight text-white leading-[1.15]">
              {t.landing.heroTitle}
            </h1>
            <p className="text-base sm:text-lg text-secondary-text max-w-2xl leading-relaxed">
              {t.landing.heroSubtitle}
            </p>
          </div>

          {/* Language Selector Inline Pill */}
          <div className="flex flex-wrap items-center gap-3">
            <div
              className="inline-flex items-center bg-surface border border-white/[0.08] rounded-full p-1"
              role="group"
              aria-label="Language choice"
            >
              <button
                type="button"
                onClick={() => setLanguage('en')}
                className={`min-h-[40px] px-4 py-1.5 rounded-full text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                  language === 'en'
                    ? 'bg-primary text-on-primary'
                    : 'text-secondary-text hover:text-white'
                }`}
              >
                English / Roman Urdu
              </button>
              <button
                type="button"
                onClick={() => setLanguage('ur')}
                className={`min-h-[40px] px-4 py-1.5 rounded-full text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                  language === 'ur'
                    ? 'bg-primary text-on-primary'
                    : 'text-secondary-text hover:text-white'
                }`}
              >
                اردو (Urdu)
              </button>
            </div>
          </div>

          {/* Primary Actions + Asymmetrical Stitch Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-stretch pt-1">
            {/* Tall Lime Hero Card: Start Voice Complaint */}
            <motion.button
              type="button"
              disabled={isOffline}
              onClick={handleStartVoice}
              whileTap={isOffline ? undefined : { scale: 0.97 }}
              className="sm:col-span-6 relative overflow-hidden rounded-[24px] bg-primary hover:bg-primary-bright text-on-primary p-6 flex flex-col justify-between min-h-[196px] text-start transition-shadow hover:shadow-[0_0_36px_rgba(199,255,50,0.38)] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
            >
              <div className="flex items-center justify-between w-full">
                <span className="relative inline-flex items-center justify-center w-12 h-12 rounded-full border border-on-primary/25 bg-on-primary/5">
                  <span className="absolute inset-0 rounded-full border border-on-primary/20 animate-ripple" />
                  <Mic className="w-6 h-6" />
                </span>
                <ArrowUpRight className="w-6 h-6" />
              </div>
              <div className="pt-8 flex flex-col gap-1">
                <span className="font-heading text-2xl font-semibold">
                  {t.landing.startVoice}
                </span>
                <span className="text-sm text-on-primary/80">
                  {t.voice.subtitle}
                </span>
              </div>
            </motion.button>

            {/* Right Stack: Lavender Type Instead + Soft Pink My Complaints */}
            <div className="sm:col-span-6 grid grid-rows-2 gap-4">
              <motion.button
                type="button"
                disabled={isOffline}
                onClick={handleTypeInstead}
                whileTap={isOffline ? undefined : { scale: 0.97 }}
                className="rounded-[24px] bg-lavender hover:opacity-95 text-on-lavender p-5 flex flex-col justify-between text-start min-h-[92px] transition-transform hover:-translate-y-0.5 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
              >
                <div className="flex items-center justify-between w-full">
                  <span className="inline-flex items-center justify-center w-10 h-10 rounded-full border border-on-lavender/25">
                    <Keyboard className="w-5 h-5" />
                  </span>
                  <ArrowUpRight className="w-5 h-5" />
                </div>
                <span className="font-heading text-lg font-semibold pt-2">
                  {t.landing.typeInstead}
                </span>
              </motion.button>

              <Link
                href="/complaints"
                className="rounded-[24px] bg-soft-pink hover:opacity-95 text-on-soft-pink p-5 flex flex-col justify-between text-start min-h-[92px] transition-transform hover:-translate-y-0.5 active:scale-[0.97]"
              >
                <div className="flex items-center justify-between w-full">
                  <span className="inline-flex items-center justify-center w-10 h-10 rounded-full border border-on-soft-pink/25">
                    <History className="w-5 h-5" />
                  </span>
                  <ArrowUpRight className="w-5 h-5" />
                </div>
                <span className="font-heading text-lg font-semibold pt-2">
                  {t.nav.complaints}
                </span>
              </Link>
            </div>
          </div>

          {/* Emergency Safety Note Strip */}
          <div className="rounded-[20px] bg-emergency/10 border border-emergency/35 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 text-emergency">
              <ShieldAlert className="w-5 h-5 shrink-0" />
              <span className="text-sm font-medium">{t.emergencyNote}</span>
            </div>
            <a
              href="tel:118"
              className="px-4 py-1.5 rounded-full bg-emergency text-on-emergency text-xs font-bold hover:opacity-90 transition-opacity"
            >
              118
            </a>
          </div>
        </div>

        {/* Right Column: Dominant Hero Orb + Recent Activity */}
        <div className="lg:col-span-5 flex flex-col items-center gap-6 order-1 lg:order-2 min-w-0">
          <div className="relative flex flex-col items-center justify-center">
            <AwazOrb state="idle" level={0} size={orbSize} />
          </div>

          {recentPreview.length > 0 && (
            <div className="w-full rounded-[24px] bg-surface border border-white/[0.08] p-5 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-white">
                  {t.landing.recentTitle}
                </h2>
                <Link
                  href="/complaints"
                  className="text-xs text-primary hover:underline"
                >
                  {t.landing.seeAll}
                </Link>
              </div>
              <ul className="flex flex-col gap-2.5">
                {recentPreview.map((item) => (
                  <li key={item.id}>
                    <Link
                      href="/complaints"
                      className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-surface-2 hover:bg-white/[0.07] border border-white/[0.06] transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-9 h-9 rounded-full bg-primary/15 text-primary flex items-center justify-center shrink-0">
                          <Bolt className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm text-white truncate">{item.area}</p>
                          <p className="text-[11px] text-secondary-text truncate">
                            {item.status} • {formatPakistanTime(item.createdAt, language)}
                          </p>
                        </div>
                      </div>
                      <ArrowUpRight className="w-4 h-4 text-secondary-text shrink-0" />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </section>

      {/* Three-Step How It Works */}
      <section className="flex flex-col gap-5">
        <h2 className="font-heading text-xl sm:text-2xl font-medium text-white">
          {t.landing.howItWorksTitle}
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {t.landing.steps.map((step, idx) => {
            const accentColors = [
              'text-primary border-primary/25 bg-primary/10',
              'text-lavender border-lavender/25 bg-lavender/10',
              'text-soft-pink border-soft-pink/25 bg-soft-pink/10',
            ];
            return (
              <div
                key={step.title}
                className="rounded-[24px] bg-surface border border-white/[0.08] p-6 flex flex-col gap-3"
              >
                <span
                  className={`inline-flex items-center justify-center w-9 h-9 rounded-full border text-sm font-semibold ${accentColors[idx % 3]}`}
                >
                  {idx + 1}
                </span>
                <h3 className="font-heading text-base font-semibold text-white">
                  {step.title}
                </h3>
                <p className="text-sm text-secondary-text leading-relaxed">
                  {step.desc}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* PWA Install Hint Card */}
      {!isStandalone && !pwaDismissed && (
        <section className="rounded-[24px] bg-surface border border-white/[0.08] p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-full bg-lavender/15 border border-lavender/30 text-lavender flex items-center justify-center shrink-0">
              <Download className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-white">{t.system.pwaTitle}</h3>
              <p className="text-xs text-secondary-text mt-0.5">
                {isIos ? t.system.pwaIosHint : t.system.pwaDesc}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={async () => {
                const outcome = await promptInstall();
                if (outcome === 'ios') {
                  addToast({
                    type: 'info',
                    title: t.system.pwaTitle,
                    description: t.system.pwaIosHint,
                  });
                } else if (outcome === 'manual') {
                  addToast({
                    type: 'info',
                    title: t.system.pwaTitle,
                    description: t.system.pwaManualHint,
                  });
                }
              }}
              className="min-h-[44px] px-4 py-2 rounded-full bg-surface-2 hover:bg-white/10 border border-white/10 text-xs font-medium text-white cursor-pointer"
            >
              {t.system.pwaInstallBtn}
            </button>
            <button
              type="button"
              onClick={dismissPwaHint}
              aria-label={t.system.dismiss}
              className="min-w-[44px] min-h-[44px] w-11 h-11 rounded-full hover:bg-white/10 flex items-center justify-center text-secondary-text hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </section>
      )}
    </main>
  );
}
