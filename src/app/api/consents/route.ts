import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { recordAuditEvent } from '@/lib/server/audit';
import { requireAuth } from '@/lib/server/auth';
import { getMissingFirebaseAdminVars } from '@/lib/server/env';
import { ApiError, handleApiError, logServerEvent } from '@/lib/server/errors';
import { getAdminDb } from '@/lib/server/firebaseAdmin';
import { requireAllowedOrigin } from '@/lib/server/origin';
import { enforceUserAndIpRateLimit } from '@/lib/server/rateLimit';
import { parseStrictBody } from '@/lib/server/validate';

const ConsentSchema = z
  .object({
    type: z.enum(['voice_and_data_intake']),
    version: z.string().min(1).max(32),
    saveTranscriptOptIn: z.boolean(),
  })
  .strict();

export async function POST(request: Request) {
  let uid: string | null = null;
  try {
    requireAllowedOrigin(request);
    const user = await requireAuth(request);
    uid = user.uid;

    enforceUserAndIpRateLimit({
      request,
      uid,
      scope: 'consents_create',
      userLimit: 20,
      ipLimit: 40,
      windowMs: 60_000,
    });

    const body = await parseStrictBody(request, ConsentSchema);
    const db = getAdminDb();
    if (!db) {
      const missing = getMissingFirebaseAdminVars();
      throw new ApiError(
        503,
        'NOT_CONFIGURED',
        `Firestore is not configured. Missing: ${missing.join(', ')}`,
        missing
      );
    }

    const now = new Date().toISOString();
    const consentId = `cns_${crypto.randomUUID()}`;

    await db.collection('consents').doc(consentId).set({
      schemaVersion: 1,
      uid,
      type: body.type,
      version: body.version,
      saveTranscriptOptIn: body.saveTranscriptOptIn,
      acceptedAt: now,
    });

    await db
      .collection('users')
      .doc(uid)
      .set(
        {
          schemaVersion: 1,
          uid,
          email: user.email ?? null,
          displayName: user.name ?? null,
          saveTranscriptOptIn: body.saveTranscriptOptIn,
          lastConsentVersion: body.version,
          lastConsentAt: now,
          updatedAt: now,
        },
        { merge: true }
      );

    await recordAuditEvent({ uid, event: 'consent_recorded', statusCode: 201 });
    logServerEvent({ event: 'consents_create', uid, status: 201 });

    return NextResponse.json(
      {
        consentId,
        acceptedAt: now,
        saveTranscriptOptIn: body.saveTranscriptOptIn,
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err, 'consents_create', uid);
  }
}
