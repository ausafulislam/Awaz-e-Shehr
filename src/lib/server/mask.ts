import crypto from 'node:crypto';

/**
 * Masks a consumer reference number so only the last 4 characters are kept.
 */
export function maskConsumerRef(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.length <= 4) return '••••';
  return `${'•'.repeat(Math.min(6, trimmed.length - 4))}${trimmed.slice(-4)}`;
}

/**
 * One-way hash of uid for privacy-safe audit logs (no raw PII or tokens).
 */
export function hashUidForLog(uid: string): string {
  return crypto.createHash('sha256').update(uid).digest('hex').slice(0, 16);
}
