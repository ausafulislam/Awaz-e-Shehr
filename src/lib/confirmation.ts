import type { ChannelId } from '@/config/directory';

export const AFFIRMATIVE_WORDS = [
  // English
  'yes',
  'yeah',
  'yep',
  'yup',
  'sure',
  'ok',
  'okay',
  'confirm',
  'confirmed',
  'send',
  'correct',
  'approved',
  // Roman Urdu
  'haan',
  'han',
  'hanji',
  'haanji',
  'ji',
  'theek',
  'thik',
  'bilkul',
  'bhej',
  'bhejdo',
  'bhejdein',
  'kardo',
  'zaroor',
  'sahi',
  // Urdu script
  'ہاں',
  'جی',
  'ٹھیک',
  'بالکل',
  'بھیجیں',
  'کردو',
  'درست',
  'ضرور',
  'منظور',
] as const;

export const AFFIRMATIVE_PHRASES = [
  // English
  'send it',
  'go ahead',
  'please send',
  'do it',
  'yes send',
  'yes please',
  // Roman Urdu
  'ji haan',
  'ji han',
  'theek hai',
  'thik hai',
  'bhej do',
  'bhej dein',
  'bhej den',
  'bhej du',
  'kar do',
  'kar dein',
  'kar den',
  'sahi hai',
  // Urdu script
  'جی ہاں',
  'ٹھیک ہے',
  'بھیج دیں',
  'بھیج دو',
  'کر دیں',
] as const;

export const NEGATIVE_WORDS = [
  // English
  'no',
  'nope',
  'nah',
  'cancel',
  'stop',
  'wait',
  'change',
  'edit',
  'wrong',
  'incorrect',
  'nevermind',
  // Roman Urdu
  'nahi',
  'nahin',
  'nhi',
  'mat',
  'ruko',
  'ruk',
  'galat',
  'ghalat',
  'badlo',
  'tabdeel',
  // Urdu script
  'نہیں',
  'مت',
  'رکو',
  'غلط',
  'تبدیل',
  'منسوخ',
] as const;

export const NEGATIVE_PHRASES = [
  // English
  'hold on',
  'do not send',
  "don't send",
  'dont send',
  'not yet',
  'never mind',
  // Roman Urdu
  'mat bhejo',
  'mat bhejen',
  'na bhejo',
  'na bhejen',
  'abhi nahi',
  'abhi nhi',
  'band karo',
  'nahi bhejna',
  'nahin bhejna',
  // Urdu script
  'مت بھیجیں',
  'مت بھیجو',
  'نہ بھیجیں',
  'رک جائیں',
  'ابھی نہیں',
] as const;

const AFFIRMATIVE_WORD_SET = new Set<string>(AFFIRMATIVE_WORDS);
const NEGATIVE_WORD_SET = new Set<string>(NEGATIVE_WORDS);

function normalizeForMatching(text: string): string {
  return text
    .toLowerCase()
    .replace(/[.,!?؟،؛:"()[\]{}]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function matchesAnyPhrase(normalized: string, phrases: readonly string[]): boolean {
  for (const phrase of phrases) {
    const pattern = new RegExp(`(?:^|\\s)${escapeRegex(phrase)}(?:$|\\s)`);
    if (pattern.test(normalized)) {
      return true;
    }
  }
  return false;
}

function matchesAnyWord(tokens: string[], wordSet: Set<string>): boolean {
  for (const token of tokens) {
    if (wordSet.has(token)) {
      return true;
    }
  }
  return false;
}

/**
 * Deterministic check for explicit cancellation or refusal.
 * Must always take precedence over affirmative cues.
 */
export function isNegative(text: string): boolean {
  const normalized = normalizeForMatching(text);
  if (!normalized) return false;
  if (matchesAnyPhrase(normalized, NEGATIVE_PHRASES)) {
    return true;
  }
  const tokens = normalized.split(' ').filter(Boolean);
  return matchesAnyWord(tokens, NEGATIVE_WORD_SET);
}

/**
 * Deterministic check for explicit send confirmation.
 * Returns false whenever a negative cue is also present.
 */
export function isAffirmative(text: string): boolean {
  const normalized = normalizeForMatching(text);
  if (!normalized) return false;
  if (isNegative(normalized)) return false;

  if (matchesAnyPhrase(normalized, AFFIRMATIVE_PHRASES)) {
    return true;
  }
  const tokens = normalized.split(' ').filter(Boolean);
  return matchesAnyWord(tokens, AFFIRMATIVE_WORD_SET);
}

export function normalizeChannelIds(
  channelIds?: readonly string[] | null
): ChannelId[] {
  const valid: ChannelId[] = [];
  for (const id of channelIds ?? []) {
    if ((id === 'ke_email' || id === 'ke_whatsapp') && !valid.includes(id)) {
      valid.push(id);
    }
  }
  return valid.length > 0 ? valid : ['ke_email'];
}

export function channelIdsMatch(a: readonly string[], b: readonly string[]): boolean {
  const normA = [...normalizeChannelIds(a)].sort();
  const normB = [...normalizeChannelIds(b)].sort();
  if (normA.length !== normB.length) return false;
  return normA.every((val, idx) => val === normB[idx]);
}

export function parseChannelPreferenceFromText(text: string): ChannelId[] | null {
  const lower = text.toLowerCase();
  const mentionsEmail = /\b(email|gmail|e-mail|mail)\b|ای میل/i.test(lower);
  const mentionsWhatsapp = /\b(whatsapp|whats app)\b|واٹس ایپ/i.test(lower);
  const mentionsBoth = /\b(both|dono|donon)\b|دونوں/i.test(lower);

  if (mentionsBoth || (mentionsEmail && mentionsWhatsapp)) {
    return ['ke_email', 'ke_whatsapp'];
  }
  if (mentionsWhatsapp) {
    return ['ke_whatsapp'];
  }
  if (mentionsEmail) {
    return ['ke_email'];
  }
  return null;
}
