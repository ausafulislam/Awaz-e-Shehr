import { NextResponse } from 'next/server';
import { recordAuditEvent } from '@/lib/server/audit';
import { requireAuth } from '@/lib/server/auth';
import { getMissingFirebaseAdminVars } from '@/lib/server/env';
import { ApiError, handleApiError, logServerEvent } from '@/lib/server/errors';
import { getAdminDb } from '@/lib/server/firebaseAdmin';
import { requireAllowedOrigin } from '@/lib/server/origin';
import { enforceUserAndIpRateLimit } from '@/lib/server/rateLimit';

async function deleteCollectionByUid(
  collectionName: string,
  uid: string
): Promise<number> {
  const db = getAdminDb();
  if (!db) return 0;

  let deleted = 0;
  while (true) {
    const snap = await db
      .collection(collectionName)
      .where('uid', '==', uid)
      .limit(200)
      .get();
    if (snap.empty) break;

    const batch = db.batch();
    snap.docs.forEach((doc) => batch.delete(doc.ref));
    await batch.commit();
    deleted += snap.size;
  }
  return deleted;
}

export async function DELETE(request: Request) {
  let uid: string | null = null;
  try {
    requireAllowedOrigin(request);
    const user = await requireAuth(request);
    uid = user.uid;

    enforceUserAndIpRateLimit({
      request,
      uid,
      scope: 'me_delete',
      userLimit: 5,
      ipLimit: 10,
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

    await deleteCollectionByUid('complaints', uid);
    await deleteCollectionByUid('consents', uid);
    await deleteCollectionByUid('approvals', uid);
    await db.collection('users').doc(uid).delete();

    // Keep only anonymized audit event
    await recordAuditEvent({ uid, event: 'user_data_deleted', statusCode: 200 });
    logServerEvent({ event: 'me_delete', uid, status: 200 });

    return NextResponse.json({ deleted: true }, { status: 200 });
  } catch (err) {
    return handleApiError(err, 'me_delete', uid);
  }
}
