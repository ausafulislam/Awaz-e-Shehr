import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/server/auth';
import { getServerEnvPresenceStatus, isMocksForced } from '@/lib/server/env';
import {
  ApiError,
  classifySafeBackendError,
  handleApiError,
  logServerEvent,
} from '@/lib/server/errors';
import { getAdminDb, validatePrivateKeyPem } from '@/lib/server/firebaseAdmin';
import { enforceUserAndIpRateLimit } from '@/lib/server/rateLimit';

export async function GET(request: Request) {
  let uid: string | null = null;
  try {
    const user = await requireAuth(request);
    uid = user.uid;

    enforceUserAndIpRateLimit({
      request,
      uid,
      scope: 'diagnostics_read',
      userLimit: 30,
      ipLimit: 60,
      windowMs: 60_000,
    });

    const privateKeyPem = validatePrivateKeyPem();
    const adminProj = process.env.FIREBASE_PROJECT_ID?.trim().replace(/^['"]|['"]$/g, '') || '';
    const publicProj = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() || '';
    const projectIdMatchesPublic = Boolean(adminProj && publicProj && adminProj === publicProj);

    let firestoreCheck: {
      ok: boolean;
      code?: string;
      diagnostic?: string;
      message?: string;
    } = { ok: false, code: 'NOT_CONFIGURED', message: 'Firestore is not configured.' };

    try {
      const db = getAdminDb();
      if (db) {
        await db.collection('complaints').where('uid', '==', uid).limit(1).get();
        firestoreCheck = { ok: true };
      }
    } catch (err) {
      if (err instanceof ApiError) {
        firestoreCheck = {
          ok: false,
          code: err.code,
          message: err.publicMessage,
        };
      } else {
        const classified = classifySafeBackendError(err);
        firestoreCheck = {
          ok: false,
          code: classified.code,
          diagnostic: classified.category,
          message: classified.message,
        };
      }
    }

    logServerEvent({ event: 'diagnostics_read', uid, status: 200 });

    return NextResponse.json(
      {
        serviceMode: isMocksForced() ? 'mock' : 'real',
        serverVars: getServerEnvPresenceStatus(),
        checks: {
          privateKeyPem,
          projectIdMatchesPublic,
          firestoreCheck,
        },
      },
      {
        status: 200,
        headers: {
          'Cache-Control': 'no-store',
        },
      }
    );
  } catch (err) {
    return handleApiError(err, 'diagnostics_read', uid);
  }
}
