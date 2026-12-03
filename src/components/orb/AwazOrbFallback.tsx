'use client';

import React from 'react';
import type { OrbState } from '@/types/awaz';

interface AwazOrbFallbackProps {
  state: OrbState;
  level?: number;
  size?: number;
}

export function AwazOrbFallback({ state, level = 0, size = 300 }: AwazOrbFallbackProps) {
  const isAlert = state === 'error' || state === 'hazard';
  const isThinking = state === 'thinking';
  const isMuted = state === 'muted';

  const scale =
    state === 'listening' || state === 'speaking'
      ? 1 + level * 0.06
      : state === 'muted'
      ? 0.97
      : 1;

  const conicBackground = isAlert
    ? 'conic-gradient(from 40deg, #FF5555, #C5A1FF, #FF5555, #FFFFFF, #FF5555)'
    : isThinking
    ? 'conic-gradient(from 120deg, #C5A1FF, #9EDBFF, #C5A1FF, #FFFFFF, #C5A1FF)'
    : 'conic-gradient(from 0deg, #C7FF32, #C5A1FF, #9EDBFF, #FFFFFF, #C7FF32)';

  return (
    <div
      style={{
        width: size,
        height: size,
        transform: `scale(${scale})`,
        transition: 'transform 160ms ease-out, filter 400ms ease',
      }}
      className="relative rounded-full flex items-center justify-center select-none"
      aria-hidden="true"
    >
      <svg className="absolute w-0 h-0" aria-hidden="true">
        <defs>
          <filter id="awaz-liquid-turbulence">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.015"
              numOctaves="3"
              seed="7"
            />
            <feDisplacementMap in="SourceGraphic" scale="18" />
          </filter>
        </defs>
      </svg>

      {/* Outer Glow */}
      <div
        className="absolute inset-4 rounded-full blur-2xl opacity-45"
        style={{
          background: isAlert
            ? 'radial-gradient(circle, rgba(255,85,85,0.55) 0%, transparent 72%)'
            : isThinking
            ? 'radial-gradient(circle, rgba(197,161,255,0.5) 0%, transparent 72%)'
            : 'radial-gradient(circle, rgba(199,255,50,0.45) 0%, rgba(197,161,255,0.3) 50%, transparent 74%)',
        }}
      />

      {/* Connecting Pulse Ring */}
      {state === 'connecting' && (
        <span className="absolute inset-6 rounded-full border border-primary/60 animate-ripple" />
      )}

      {/* Glass Sphere Shell */}
      <div
        className={`relative w-[76%] h-[76%] rounded-full overflow-hidden border border-white/25 bg-deep shadow-[inset_0_0_32px_rgba(255,255,255,0.2)] ${
          isMuted ? 'grayscale opacity-45' : ''
        }`}
      >
        <div
          className="absolute -inset-6 opacity-85 blur-md animate-orb-fallback"
          style={{
            background: conicBackground,
            filter: 'url(#awaz-liquid-turbulence) blur(10px)',
          }}
        />
        <div
          className="absolute inset-0 rounded-full"
          style={{
            background:
              'radial-gradient(circle at 30% 25%, rgba(255,255,255,0.45) 0%, rgba(255,255,255,0.06) 28%, rgba(0,0,0,0.65) 75%, rgba(197,161,255,0.35) 100%)',
          }}
        />
      </div>
    </div>
  );
}
