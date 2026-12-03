'use client';

import React, { useSyncExternalStore } from 'react';
import dynamic from 'next/dynamic';
import { AlertTriangle, MicOff } from 'lucide-react';
import type { OrbState } from '@/types/awaz';
import { AwazOrbFallback } from './AwazOrbFallback';

const AwazOrbCanvas = dynamic(() => import('./AwazOrbCanvas'), {
  ssr: false,
});

export interface AwazOrbProps {
  state: OrbState;
  level?: number;
  size?: number;
  className?: string;
}

let cachedWebGLSupport: boolean | null = null;

function getWebGLSnapshot(): boolean | null {
  if (typeof window === 'undefined') return null;
  if (cachedWebGLSupport !== null) return cachedWebGLSupport;
  try {
    const canvas = document.createElement('canvas');
    cachedWebGLSupport = !!(
      window.WebGLRenderingContext &&
      (canvas.getContext('webgl') || canvas.getContext('experimental-webgl'))
    );
  } catch {
    cachedWebGLSupport = false;
  }
  return cachedWebGLSupport;
}

const emptySubscribe = () => () => {};

export function AwazOrb({ state, level = 0, size = 300, className = '' }: AwazOrbProps) {
  const webglSupported = useSyncExternalStore(
    emptySubscribe,
    getWebGLSnapshot,
    () => null
  );

  return (
    <div
      style={{ width: size, height: size }}
      className={`relative flex items-center justify-center shrink-0 ${className}`}
    >
      {webglSupported === true ? (
        <AwazOrbCanvas state={state} level={level} size={size} />
      ) : (
        <AwazOrbFallback state={state} level={level} size={size} />
      )}

      {/* Muted Badge */}
      {state === 'muted' && (
        <div
          className="absolute bottom-6 right-6 w-10 h-10 rounded-full bg-surface-2 border border-white/15 flex items-center justify-center shadow-lg"
          aria-label="Microphone muted"
        >
          <MicOff className="w-4 h-4 text-secondary-text" />
        </div>
      )}

      {/* Hazard Warning Icon Overlay */}
      {state === 'hazard' && (
        <div
          className="absolute inset-0 flex items-center justify-center pointer-events-none"
          aria-hidden="true"
        >
          <div className="w-16 h-16 rounded-full bg-emergency/90 text-on-emergency flex items-center justify-center shadow-2xl animate-pulse">
            <AlertTriangle className="w-8 h-8" />
          </div>
        </div>
      )}
    </div>
  );
}
