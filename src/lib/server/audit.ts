import crypto from 'node:crypto';
import { getAdminDb } from './firebaseAdmin';
import { hashUidForLog } from './mask';

/**
 * Writes anonymized audit events to Firestore `auditEvents` collection.
 * Never writes transcripts, tokens, emails, phone numbers, or consumer numbers.
 */
export async function recordAuditEvent(params: {
  uid: string;
  event: string;
  statusCode: number;
  channelId?: string;
}): Promise<void> {
  const db = getAdminDb();
  if (!db) return;

  try {
    await db
      .collection('auditEvents')
      .doc(`evt_${crypto.randomUUID()}`)
      .set({
        schemaVersion: 1,
        uidHash: hashUidForLog(params.uid),
        event: params.event,
        statusCode: params.statusCode,
        ...(params.channelId ? { channelId: params.channelId } : {}),
        createdAt: new Date().toISOString(),
      });
  } catch {
    // Audit logging is best-effort and must never crash user requests or leak secrets
  }
}
