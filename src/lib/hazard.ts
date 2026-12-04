const HAZARD_PATTERNS: RegExp[] = [
  /\bspark(ing|s|ed)?\b/i,
  /\bhanging\s+wire(s)?\b/i,
  /\bfallen\s+wire(s)?\b/i,
  /\bbroken\s+wire(s)?\b/i,
  /\bexposed\s+(wire|live|cable|part)/i,
  /\blive\s+wire(s)?\b/i,
  /\belectric\s+shock\b/i,
  /\bshock(ed|ing)?\b/i,
  /\bfire\b/i,
  /\bburning\s+(pole|wire|transformer|meter|cable)/i,
  /\bsmoke\b/i,
  /\bcurrent\s+lag/i,
  /\bchingari\b/i,
  /\baag\b/i,
  /\btar\s+(gira|latak|toot|tuta|nangi|jal)/i,
  /\bnangi\s+tar\b/i,
  /\bkhamba\s+(current|jal|gir)/i,
  /چنگاری/,
  /آگ/,
  /تار\s*(گرا|لٹک|ٹوٹ|ننگی)/,
  /کرنٹ/,
  /شاک/,
];

export interface HazardCheckResult {
  hazard: boolean;
  matchedTerm: string | null;
}

/**
 * Deterministic code-level hazard scanner.
 * Runs outside the AI model directly on transcript text.
 */
export function checkHazardInText(text: string): HazardCheckResult {
  if (!text) return { hazard: false, matchedTerm: null };
  for (const pattern of HAZARD_PATTERNS) {
    const match = text.match(pattern);
    if (match) {
      return { hazard: true, matchedTerm: match[0] };
    }
  }
  return { hazard: false, matchedTerm: null };
}

/**
 * Mask consumer reference numbers so full account identifiers are never exposed in lists/logs.
 */
export function maskConsumerNumber(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.length <= 4) return '••••';
  const visible = trimmed.slice(-4);
  return `${'•'.repeat(Math.min(6, trimmed.length - 4))}${visible}`;
}

/**
 * Format a UTC ISO timestamp in Pakistan Standard Time (Asia/Karachi).
 */
export function formatPakistanTime(isoUtc: string, locale: 'en' | 'ur' = 'en'): string {
  try {
    const date = new Date(isoUtc);
    return new Intl.DateTimeFormat(locale === 'ur' ? 'ur-PK' : 'en-PK', {
      timeZone: 'Asia/Karachi',
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(date);
  } catch {
    return isoUtc;
  }
}

export function detectUrduScript(text: string): boolean {
  return /[\u0600-\u06FF]/.test(text);
}

export const WHATSAPP_SAFE_TEXT_LIMIT = 1800;

export function formatSafeWhatsAppText(rawText: string): {
  text: string;
  truncated: boolean;
} {
  const normalized = rawText.trim();
  if (normalized.length <= WHATSAPP_SAFE_TEXT_LIMIT) {
    return { text: normalized, truncated: false };
  }

  // Slice using spread code points so multi-byte Urdu/emoji pairs never split cleanly
  const chars = Array.from(normalized);
  const maxContent = WHATSAPP_SAFE_TEXT_LIMIT - 3;
  let sliced = chars.slice(0, maxContent).join('');
  const lastSpace = sliced.lastIndexOf(' ');
  if (lastSpace > maxContent * 0.7) {
    sliced = sliced.slice(0, lastSpace);
  }
  return { text: `${sliced.trimEnd()}...`, truncated: true };
}
