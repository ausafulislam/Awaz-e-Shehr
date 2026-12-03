'use client';

import React, { useEffect, useState } from 'react';
import { useAwazStore } from '@/store/useAwazStore';

export function TopographicBackground() {
  const reduceMotion = useAwazStore((s) => s.reduceMotion);
  const [offset, setOffset] = useState({ x: 0, y: 0 });

  useEffect(() => {
    if (reduceMotion) return;
    if (typeof window === 'undefined') return;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isDesktop = window.matchMedia('(min-width: 1024px) and (pointer: fine)').matches;
    if (prefersReduced || !isDesktop) return;

    const handleMove = (e: PointerEvent) => {
      const nx = (e.clientX / window.innerWidth - 0.5) * 14;
      const ny = (e.clientY / window.innerHeight - 0.5) * 14;
      setOffset({ x: nx, y: ny });
    };

    window.addEventListener('pointermove', handleMove, { passive: true });
    return () => window.removeEventListener('pointermove', handleMove);
  }, [reduceMotion]);

  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden z-0" aria-hidden="true">
      {/* Subtle radial ambient glow */}
      <div
        className="absolute -top-32 right-0 w-[640px] h-[640px] rounded-full opacity-20 blur-[120px]"
        style={{
          background:
            'radial-gradient(circle, rgba(199,255,50,0.16) 0%, rgba(197,161,255,0.12) 45%, rgba(5,5,5,0) 75%)',
          transform: `translate3d(${offset.x * 0.6}px, ${offset.y * 0.6}px, 0)`,
          transition: 'transform 220ms ease-out',
        }}
      />

      {/* Topographic Contour Lines Top Right */}
      <svg
        className="absolute -top-8 -right-8 w-[420px] h-[420px] lg:w-[560px] lg:h-[560px] opacity-[0.12] text-white"
        style={{
          transform: `translate3d(${offset.x}px, ${offset.y}px, 0)`,
          transition: 'transform 220ms ease-out',
        }}
        viewBox="0 0 400 400"
        fill="none"
      >
        <path
          d="M120 -20C140 60 220 90 290 70C360 50 420 110 430 190"
          stroke="currentColor"
          strokeWidth="1"
        />
        <path
          d="M80 -20C110 85 210 120 300 95C380 72 440 140 440 230"
          stroke="currentColor"
          strokeWidth="1"
        />
        <path
          d="M40 -20C80 110 200 155 310 125C395 100 450 175 450 270"
          stroke="currentColor"
          strokeWidth="1"
        />
        <path
          d="M160 -20C175 40 235 65 285 50C340 35 390 80 410 150"
          stroke="currentColor"
          strokeWidth="1"
        />
        <path
          d="M5 -20C50 145 190 195 320 160C405 135 460 215 460 320"
          stroke="currentColor"
          strokeWidth="0.75"
        />
      </svg>

      {/* Faint Bottom Left Contours */}
      <svg
        className="hidden md:block absolute -bottom-16 -left-16 w-[440px] h-[440px] opacity-[0.07] text-lavender"
        style={{
          transform: `translate3d(${-offset.x * 0.7}px, ${-offset.y * 0.7}px, 0)`,
          transition: 'transform 220ms ease-out',
        }}
        viewBox="0 0 400 400"
        fill="none"
      >
        <path
          d="M-20 150C60 160 110 220 100 290C90 360 150 410 240 420"
          stroke="currentColor"
          strokeWidth="1"
        />
        <path
          d="M-20 110C80 125 145 205 130 300C118 380 185 430 285 435"
          stroke="currentColor"
          strokeWidth="1"
        />
        <path
          d="M-20 70C105 90 185 190 165 310C150 400 225 450 330 455"
          stroke="currentColor"
          strokeWidth="1"
        />
      </svg>
    </div>
  );
}
