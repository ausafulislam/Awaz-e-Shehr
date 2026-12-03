'use client';

import React, { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useAwazStore } from '@/store/useAwazStore';

interface ModalShellProps {
  open: boolean;
  onClose?: () => void;
  ariaLabel: string;
  children: React.ReactNode;
  variant?: 'modal' | 'sheet';
  maxWidthClass?: string;
}

export function ModalShell({
  open,
  onClose,
  ariaLabel,
  children,
  variant = 'modal',
  maxWidthClass = 'max-w-lg',
}: ModalShellProps) {
  const reduceMotion = useAwazStore((s) => s.reduceMotion);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const prevFocused = document.activeElement as HTMLElement | null;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && onClose) {
        onClose();
        return;
      }
      if (e.key === 'Tab' && panelRef.current) {
        const focusable = panelRef.current.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    const focusTimer = setTimeout(() => {
      const firstBtn = panelRef.current?.querySelector<HTMLElement>(
        'button, [href], input, select, textarea'
      );
      firstBtn?.focus();
    }, 30);

    return () => {
      clearTimeout(focusTimer);
      document.removeEventListener('keydown', handleKeyDown);
      prevFocused?.focus?.();
    };
  }, [open, onClose]);

  const springTransition = reduceMotion
    ? { duration: 0.16 }
    : { type: 'spring' as const, stiffness: 360, damping: 30 };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={ariaLabel}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 bg-deep/80 backdrop-blur-md"
          />
          <motion.div
            ref={panelRef}
            initial={
              variant === 'sheet'
                ? { opacity: 0, y: 40 }
                : { opacity: 0, scale: 0.96, y: 12 }
            }
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={
              variant === 'sheet'
                ? { opacity: 0, y: 40 }
                : { opacity: 0, scale: 0.96, y: 12 }
            }
            transition={springTransition}
            className={`relative z-10 w-full ${maxWidthClass} bg-surface border border-white/10 ${
              variant === 'sheet'
                ? 'rounded-t-[28px] sm:rounded-[24px]'
                : 'rounded-t-[28px] sm:rounded-[24px]'
            } p-6 shadow-2xl max-h-[90dvh] overflow-y-auto`}
          >
            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
