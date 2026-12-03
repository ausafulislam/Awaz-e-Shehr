import crypto from 'node:crypto';
import type { ChannelId } from '@/config/directory';
import { getMissingFirebaseAdminVars } from './env';
import { ApiError } from './errors';
import { getAdminDb } from './firebaseAdmin';

const APPROVAL_TTL_MS = 10 * 60 * 1000; // 10 minutes

// Ephemeral random fallback generated per-process only during local dev if APPROVAL_SECRET is unset
let runtimeFallbackSecret: Buffer | null = null;

function getApprovalSecret(): Buffer {
  const raw = process.env.APPROVAL_SECRET?.trim();
  if (raw && raw.length >= 16) {
    return Buffer.from(raw, 'utf8');
  }
  if (process.env.NODE_ENV === 'production') {
    throw new ApiError(
      503,
      'NOT_CONFIGURED',
      'Server approval signing is not configured. Missing: APPROVAL_SECRET',
      ['APPROVAL_SECRET']
    );
  }
  if (!runtimeFallbackSecret) {
    runtimeFallbackSecret = crypto.randomBytes(32);
  }
  return runtimeFallbackSecret;
}

export function hashReportPayload(subject: string, body: string): string {
  return crypto
    .createHash('sha256')
    .update(`${subject}\n---\n${body}`, 'utf8')
    .digest('hex');
}

interface ApprovalTokenClaims {
  id: string;
  uid: string;
  channelId: ChannelId;
  payloadHash: string;
  exp: number;
}

function signClaims(claims: ApprovalTokenClaims): string {
  const encoded = Buffer.from(JSON.stringify(claims), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getApprovalSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyTokenSignature(token: string): ApprovalTokenClaims {
  const parts = token.split('.');
  if (parts.length !== 2) {
    throw new ApiError(403, 'INVALID_APPROVAL', 'Invalid approval token format.');
  }
  const [encoded, providedSig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getApprovalSecret())
    .update(encoded)
    .digest('base64url');

  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    throw new ApiError(403, 'INVALID_APPROVAL', 'Approval signature verification failed.');
  }

  let claims: ApprovalTokenClaims;
  try {
    claims = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as ApprovalTokenClaims;
  } catch {
    throw new ApiError(403, 'INVALID_APPROVAL', 'Malformed approval token.');
  }

  if (!claims.id || !claims.uid || !claims.channelId || !claims.payloadHash || !claims.exp) {
    throw new ApiError(403, 'INVALID_APPROVAL', 'Incomplete approval token.');
  }

  if (Date.now() > claims.exp) {
    throw new ApiError(403, 'APPROVAL_EXPIRED', 'Approval token has expired. Please approve again.');
  }

  return claims;
}

/**
 * Issues a single-use HMAC-signed approval token bound to uid, channelId, and SHA-256(subject + body),
 * persisted in Firestore `approvals/{id}` with 10-minute expiry.
 */
export async function issueApprovalToken(params: {
  uid: string;
  channelId: ChannelId;
  subject: string;
  body: string;
}): Promise<{ approvalToken: string; approvalId: string; expiresAt: string }> {
  const db = getAdminDb();
  if (!db) {
    const missing = getMissingFirebaseAdminVars();
    throw new ApiError(
      503,
      'NOT_CONFIGURED',
      `Firestore is not configured on the server. Missing: ${missing.join(', ')}`,
      missing
    );
  }

  const approvalId = `apr_${crypto.randomUUID()}`;
  const exp = Date.now() + APPROVAL_TTL_MS;
  const payloadHash = hashReportPayload(params.subject, params.body);

  const claims: ApprovalTokenClaims = {
    id: approvalId,
    uid: params.uid,
    channelId: params.channelId,
    payloadHash,
    exp,
  };

  const nowIso = new Date().toISOString();
  const expiresAtIso = new Date(exp).toISOString();

  await db.collection('approvals').doc(approvalId).set({
    schemaVersion: 1,
    uid: params.uid,
    channelId: params.channelId,
    payloadHash,
    used: false,
    usedAt: null,
    expiresAt: expiresAtIso,
    createdAt: nowIso,
  });

  return {
    approvalToken: signClaims(claims),
    approvalId,
    expiresAt: expiresAtIso,
  };
}

/**
 * Atomically verifies and consumes a single-use approval token inside a Firestore transaction.
 * Rejects tampered payloads (even 1 character changed), expired tokens, wrong users/channels, and replays.
 */
export async function consumeApprovalToken(params: {
  token: string;
  uid: string;
  channelId: ChannelId;
  subject: string;
  body: string;
}): Promise<string> {
  const claims = verifyTokenSignature(params.token);

  if (claims.uid !== params.uid || claims.channelId !== params.channelId) {
    throw new ApiError(403, 'APPROVAL_MISMATCH', 'Approval token does not match user or channel.');
  }

  const expectedHash = hashReportPayload(params.subject, params.body);
  if (claims.payloadHash !== expectedHash) {
    throw new ApiError(
      403,
      'APPROVAL_PAYLOAD_CHANGED',
      'Report text was modified after approval. Please approve the updated report.'
    );
  }

  const db = getAdminDb();
  if (!db) {
    const missing = getMissingFirebaseAdminVars();
    throw new ApiError(
      503,
      'NOT_CONFIGURED',
      `Firestore is not configured on the server. Missing: ${missing.join(', ')}`,
      missing
    );
  }

  const docRef = db.collection('approvals').doc(claims.id);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(docRef);
    if (!snap.exists) {
      throw new ApiError(403, 'APPROVAL_NOT_FOUND', 'Approval record was not found.');
    }
    const data = snap.data()!;
    if (data.used === true) {
      throw new ApiError(403, 'APPROVAL_REPLAY', 'This approval token has already been used.');
    }
    if (data.uid !== params.uid || data.channelId !== params.channelId || data.payloadHash !== expectedHash) {
      throw new ApiError(403, 'APPROVAL_MISMATCH', 'Approval record mismatch.');
    }
    if (typeof data.expiresAt === 'string' && Date.now() > Date.parse(data.expiresAt)) {
      throw new ApiError(403, 'APPROVAL_EXPIRED', 'Approval token expired.');
    }

    tx.update(docRef, {
      used: true,
      usedAt: new Date().toISOString(),
    });
  });

  return claims.id;
}
