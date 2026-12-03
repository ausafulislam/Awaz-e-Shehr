'use client';

import React from 'react';
import type { OrbState } from '@/types/awaz';

interface VoiceWaveformProps {
  state: OrbState;
  level: number;
  frequencyData: number[];
  className?: string;
}

const BAR_COUNT = 40;

export function VoiceWaveform({
  state,
  level,
  frequencyData,
  className = '',
}: VoiceWaveformProps) {
  const isSilent = state === 'idle' || state === 'muted' || state === 'error';
  const isHazard = state === 'hazard';
  const isThinking = state === 'thinking';
  const isSpeaking = state === 'speaking';

  const barColorClass = isHazard || state === 'error'
    ? 'bg-emergency'
    : isThinking
    ? 'bg-lavender'
    : isMutedClass(state);

  function isMutedClass(s: OrbState) {
    if (s === 'muted') return 'bg-secondary-text/40';
    if (s === 'idle') return 'bg-white/30';
    if (s === 'speaking') return 'bg-primary';
    return 'bg-primary';
  }

  // Build 40 bars symmetric around center
  const half = BAR_COUNT / 2;
  const bars = Array.from({ length: BAR_COUNT }, (_, idx) => {
    const distFromCenter = Math.abs(idx - (half - 0.5)) / half; // 0 at center, ~1 at edges
    const envelope = Math.max(0.18, 1 - distFromCenter * 0.72);
    const freqIdx = Math.floor(distFromCenter * Math.max(0, frequencyData.length - 1));
    const freqVal = frequencyData[freqIdx] ?? 0;

    let heightRatio = 0.14;
    if (!isSilent) {
      const baseActivity = isThinking
        ? 0.35 + 0.25 * Math.sin(idx * 0.55)
        : isSpeaking
        ? Math.max(level * 0.95, freqVal * 0.9)
        : Math.max(level * 0.9, freqVal * 0.85);
      heightRatio = Math.min(1, Math.max(0.14, baseActivity * envelope));
    }

    return {
      key: idx,
      heightPx: Math.round(6 + heightRatio * 34),
      opacity: isSilent ? 0.35 : 0.45 + heightRatio * 0.55,
    };
  });

  return (
    <div
      className={`flex items-center justify-center gap-[3px] h-11 px-2 ${className}`}
      aria-hidden="true"
    >
      {bars.map((bar) => (
        <span
          key={bar.key}
          style={{
            height: `${bar.heightPx}px`,
            opacity: bar.opacity,
            transition: 'height 80ms ease-out, opacity 150ms ease-out',
          }}
          className={`w-[3px] rounded-full ${barColorClass}`}
        />
      ))}
    </div>
  );
}
