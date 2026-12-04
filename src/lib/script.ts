import { apiFetch } from '@/services/apiClient';
import { isFirebaseBrowserConfigured, isUseMocksEnabled } from '@/lib/firebaseClient';
import type { Language } from '@/types/awaz';

const DEVANAGARI_RE = /[\u0900-\u097F]/;
const ARABIC_SCRIPT_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/;

const STRONG_ROMAN_URDU_WORDS = new Set([
  'nahi',
  'nahin',
  'nhi',
  'hain',
  'hoon',
  'hun',
  'mein',
  'raat',
  'subah',
  'shaam',
  'bijli',
  'gali',
  'mohalla',
  'ilaqa',
  'ilaka',
  'aap',
  'hum',
  'hamara',
  'hamare',
  'hamari',
  'mera',
  'mere',
  'meri',
  'bhej',
  'bhejo',
  'bhejen',
  'bhejdo',
  'bhejdu',
  'bhejden',
  'doon',
  'dun',
  'karo',
  'karen',
  'karna',
  'kiya',
  'kya',
  'kyun',
  'kab',
  'kahan',
  'abhi',
  'theek',
  'thik',
  'haan',
  'hanji',
  'shukriya',
  'masla',
  'masle',
  'taar',
  'khamba',
  'gaya',
  'gayi',
  'aaj',
  'aur',
  'lekin',
  'agar',
  'phir',
  'bahut',
  'bohot',
  'zyada',
  'ghante',
  'ghantay',
  'ghar',
  'gharon',
  'poori',
  'chala',
  'batayein',
  'batao',
  'zaroor',
  'ji',
  'kr',
  'rha',
  'rahi',
  'raha',
  'rahe',
  'taraf',
  'yeh',
  'ye',
  'woh',
  'wo',
  'karke',
  'karwa',
  'shikayat',
]);

const WEAK_ROMAN_URDU_WORDS = new Set([
  'hai',
  'he',
  'ho',
  'kal',
  'par',
  'pe',
  'se',
  'ko',
  'ka',
  'ki',
  'ke',
  'band',
  'light',
  'sab',
  'kam',
  'mat',
  'na',
  'han',
  'main',
]);

export function hasDevanagari(text: string): boolean {
  return DEVANAGARI_RE.test(text);
}

export function hasArabicScript(text: string): boolean {
  return ARABIC_SCRIPT_RE.test(text);
}

export function looksLikeRomanUrdu(text: string): boolean {
  if (!text || hasArabicScript(text) || hasDevanagari(text)) return false;
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\s'-]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  if (tokens.length === 0) return false;

  let weakMatches = 0;
  for (const token of tokens) {
    if (STRONG_ROMAN_URDU_WORDS.has(token)) {
      return true;
    }
    if (WEAK_ROMAN_URDU_WORDS.has(token)) {
      weakMatches += 1;
      if (weakMatches >= 2) {
        return true;
      }
    }
  }
  return false;
}

export function getTargetScript(text: string, uiLanguage: Language): 'urdu' | 'roman' | null {
  const trimmed = text.trim();
  if (!trimmed) return null;

  if (hasDevanagari(trimmed)) {
    return uiLanguage === 'ur' ? 'urdu' : 'roman';
  }
  if (uiLanguage === 'en' && hasArabicScript(trimmed)) {
    return 'roman';
  }
  if (uiLanguage === 'ur' && !hasArabicScript(trimmed) && looksLikeRomanUrdu(trimmed)) {
    return 'urdu';
  }
  return null;
}

export function needsScriptNormalization(text: string, uiLanguage: Language): boolean {
  return getTargetScript(text, uiLanguage) !== null;
}

export function sanitizeInterimTranscript(text: string): {
  displayText: string;
  suppressedDevanagari: boolean;
  isUrdu: boolean;
} {
  if (hasDevanagari(text)) {
    return {
      displayText: '...',
      suppressedDevanagari: true,
      isUrdu: false,
    };
  }
  return {
    displayText: text,
    suppressedDevanagari: false,
    isUrdu: hasArabicScript(text),
  };
}

const CLIENT_NORMALIZE_CACHE_MAX = 250;
const clientNormalizeCache = new Map<string, string>();

function setClientCache(key: string, value: string) {
  if (clientNormalizeCache.size >= CLIENT_NORMALIZE_CACHE_MAX) {
    const oldest = clientNormalizeCache.keys().next().value;
    if (oldest) clientNormalizeCache.delete(oldest);
  }
  clientNormalizeCache.set(key, value);
}

export async function normalizeTranscriptText(
  text: string,
  uiLanguage: Language
): Promise<{ text: string; isUrdu: boolean }> {
  const trimmed = text.trim();
  if (!trimmed) {
    return { text: trimmed, isUrdu: false };
  }

  const target = getTargetScript(trimmed, uiLanguage);
  if (!target) {
    return {
      text: trimmed,
      isUrdu: hasArabicScript(trimmed),
    };
  }

  const cacheKey = `${target}:${trimmed}`;
  const cached = clientNormalizeCache.get(cacheKey);
  if (cached) {
    return {
      text: cached,
      isUrdu: hasArabicScript(cached),
    };
  }

  if (isUseMocksEnabled() || !isFirebaseBrowserConfigured()) {
    const safe = hasDevanagari(trimmed) ? '...' : trimmed;
    return { text: safe, isUrdu: hasArabicScript(safe) };
  }

  try {
    const res = await apiFetch<{ text: string; isUrdu?: boolean }>('/api/text/normalize', {
      method: 'POST',
      body: JSON.stringify({
        text: trimmed.slice(0, 600),
        target,
      }),
    });
    const out = res.text?.trim() || '';
    if (!out || hasDevanagari(out)) {
      const safe = hasDevanagari(trimmed) ? '...' : trimmed;
      return { text: safe, isUrdu: hasArabicScript(safe) };
    }
    setClientCache(cacheKey, out);
    return {
      text: out,
      isUrdu: hasArabicScript(out),
    };
  } catch {
    const safe = hasDevanagari(trimmed) ? '...' : trimmed;
    return { text: safe, isUrdu: hasArabicScript(safe) };
  }
}
