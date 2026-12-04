'use client';

import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { hasArabicScript, hasDevanagari } from '@/lib/script';
import { useAwazStore } from '@/store/useAwazStore';
import type { TranscriptMessage } from '@/types/awaz';

function StreamingText({ text, active }: { text: string; active: boolean }) {
  const reduceMotion = useAwazStore((s) => s.reduceMotion);
  const words = text.split(' ');
  const [visibleCount, setVisibleCount] = useState(
    active && !reduceMotion ? 1 : words.length
  );

  useEffect(() => {
    if (!active || reduceMotion) return;
    const interval = setInterval(() => {
      setVisibleCount((prev) => {
        if (prev >= words.length) {
          clearInterval(interval);
          return prev;
        }
        return prev + 1;
      });
    }, 55);
    return () => clearInterval(interval);
  }, [active, reduceMotion, words.length]);

  const count = !active || reduceMotion ? words.length : visibleCount;
  return <>{words.slice(0, count).join(' ')}</>;
}

export function TranscriptStream({
  messages,
  chatMode,
}: {
  messages: TranscriptMessage[];
  chatMode: boolean;
}) {
  const reduceMotion = useAwazStore((s) => s.reduceMotion);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({
      behavior: reduceMotion ? 'auto' : 'smooth',
      block: 'end',
    });
  }, [messages, reduceMotion]);

  if (messages.length === 0) {
    return null;
  }

  return (
    <div
      aria-live="polite"
      aria-label="Conversation transcript"
      className={`w-full overflow-y-auto flex flex-col gap-3 px-1 ${
        chatMode ? 'max-h-[42dvh] sm:max-h-[46dvh]' : 'max-h-[26dvh]'
      }`}
    >
      {messages.map((msg, idx) => {
        const isUser = msg.sender === 'user';
        const isLastAgent = !isUser && idx === messages.length - 1;
        const safeText = hasDevanagari(msg.text) ? '...' : msg.text;
        const isUrduMsg =
          !hasDevanagari(msg.text) && (Boolean(msg.isUrdu) || hasArabicScript(safeText));
        return (
          <motion.div
            key={msg.id}
            initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22, ease: [0.2, 0, 0, 1] }}
            dir={isUrduMsg ? 'rtl' : 'ltr'}
            className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-[88%] rounded-[20px] px-4 py-3 text-sm sm:text-base leading-relaxed ${
                isUrduMsg ? 'font-urdu text-right' : 'text-left'
              } ${
                isUser
                  ? 'bg-primary text-on-primary font-medium'
                  : 'bg-surface border border-white/[0.08] text-white'
              } ${msg.isInterim ? 'opacity-70 italic' : ''}`}
            >
              {isLastAgent && !msg.isInterim && safeText !== '...' ? (
                <StreamingText key={`${msg.id}-${safeText}`} text={safeText} active />
              ) : (
                safeText
              )}
            </div>
          </motion.div>
        );
      })}
      <div ref={bottomRef} />
    </div>
  );
}
