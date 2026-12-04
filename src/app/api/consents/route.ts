import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { recordAuditEvent } from '@/lib/server/audit';
import { requireAuth } from '@/lib/server/auth';
import { getMissingFirebaseAdminVars } from '@/lib/server/env';
import { ApiError, handleApiError, logServerEvent } from '@/lib/server/errors';
import { getAdminDb } from '@/lib/server/firebaseAdmin';
import { requireAllowedOrigin } from '@/lib/server/origin';
import {
  VOICE_PRIVACY_CONSENT_TYPE,
  VOICE_PRIVACY_CONSENT_VERSION,
} from '@/lib/consent';
import { enforceUserAndIpRateLimit } from '@/lib/server/rateLimit';
import { parseStrictBody } from '@/lib/server/validate';

const ConsentSchema = z
  .object({
    type: z.enum([VOICE_PRIVACY_CONSENT_TYPE, 'voice_and_data_intake']),
    version: z.string().min(1).max(32),
    saveTranscriptOptIn: z.boolean(),
  })
  .strict();

export async function GET(request: Request) {
  let uid: string | null = null;
  try {
    const user = await requireAuth(request);
    uid = user.uid;

    enforceUserAndIpRateLimit({
      request,
      uid,
      scope: 'consents_get',
      userLimit: 60,
      ipLimit: 120,
      windowMs: 60_000,
    });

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

    const snap = await db
      .collection('consents')
      .where('uid', '==', uid)
      .limit(50)
      .get();

    const matching = snap.docs
      .map((doc) => doc.data())
      .filter(
        (d) =>
          d.type === VOICE_PRIVACY_CONSENT_TYPE &&
          d.version === VOICE_PRIVACY_CONSENT_VERSION
      );

    if (matching.length > 0) {
      const latest = matching.sort((a, b) =>
        String(b.acceptedAt ?? '').localeCompare(String(a.acceptedAt ?? ''))
      )[0];
      return NextResponse.json(
        {
          accepted: true,
          type: VOICE_PRIVACY_CONSENT_TYPE,
          version: VOICE_PRIVACY_CONSENT_VERSION,
          saveTranscriptOptIn: Boolean(latest.saveTranscriptOptIn),
        },
        { status: 200 }
      );
    }

    const userSnap = await db.collection('users').doc(uid).get();
    const userData = userSnap.data();
    const userAccepted =
      userSnap.exists &&
      userData?.lastConsentType === VOICE_PRIVACY_CONSENT_TYPE &&
      userData?.lastConsentVersion === VOICE_PRIVACY_CONSENT_VERSION;

    return NextResponse.json(
      {
        accepted: Boolean(userAccepted),
        type: VOICE_PRIVACY_CONSENT_TYPE,
        version: VOICE_PRIVACY_CONSENT_VERSION,
        saveTranscriptOptIn: Boolean(userData?.saveTranscriptOptIn),
      },
      { status: 200 }
    );
  } catch (err) {
    return handleApiError(err, 'consents_get', uid);
  }
}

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
          lastConsentType: body.type,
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
