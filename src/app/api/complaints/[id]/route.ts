import { NextResponse } from 'next/server';
import { z } from 'zod';
import { checkHazardInText } from '@/lib/hazard';
import { recordAuditEvent } from '@/lib/server/audit';
import { requireAuth } from '@/lib/server/auth';
import { getMissingFirebaseAdminVars } from '@/lib/server/env';
import { ApiError, handleApiError, logServerEvent } from '@/lib/server/errors';
import { getAdminDb } from '@/lib/server/firebaseAdmin';
import { requireAllowedOrigin } from '@/lib/server/origin';
import { ImpactSchema } from '@/lib/server/complaintSchemas';
import { enforceUserAndIpRateLimit } from '@/lib/server/rateLimit';
import { parseStrictBody } from '@/lib/server/validate';

// Client may only transition via PATCH to 'WhatsApp opened' (once browser opened link),
// 'User says sent' (after WhatsApp opened), or 'Reference number added' (when supplying userReference).
const PatchComplaintSchema = z
  .object({
    area: z.string().min(1).max(200).optional(),
    startedAt: z.string().min(1).max(160).optional(),
    impact: ImpactSchema.optional(),
    summary: z.string().min(1).max(1000).optional(),
    userReference: z.string().min(1).max(80).optional(),
    markWhatsappOpened: z.boolean().optional(),
    markUserSent: z.boolean().optional(),
  })
  .strict();

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  let uid: string | null = null;
  try {
    const user = await requireAuth(request);
    uid = user.uid;

    enforceUserAndIpRateLimit({
      request,
      uid,
      scope: 'complaints_get',
      userLimit: 60,
      ipLimit: 120,
      windowMs: 60_000,
    });

    const { id } = await context.params;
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

    const snap = await db.collection('complaints').doc(id).get();
    if (!snap.exists) throw new ApiError(404, 'NOT_FOUND', 'Complaint record not found.');

    const data = snap.data()!;
    if (data.uid !== uid) {
      throw new ApiError(403, 'FORBIDDEN', 'You do not have access to this complaint.');
    }

    logServerEvent({ event: 'complaint_get', uid, status: 200 });
    return NextResponse.json({ complaint: { id: snap.id, ...data } }, { status: 200 });
  } catch (err) {
    return handleApiError(err, 'complaint_get', uid);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  let uid: string | null = null;
  try {
    requireAllowedOrigin(request);
    const user = await requireAuth(request);
    uid = user.uid;

    enforceUserAndIpRateLimit({
      request,
      uid,
      scope: 'complaints_patch',
      userLimit: 30,
      ipLimit: 60,
      windowMs: 60_000,
    });

    const { id } = await context.params;
    const body = await parseStrictBody(request, PatchComplaintSchema);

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

    const docRef = db.collection('complaints').doc(id);
    const snap = await docRef.get();
    if (!snap.exists) throw new ApiError(404, 'NOT_FOUND', 'Complaint record not found.');

    const existing = snap.data()!;
    if (existing.uid !== uid) {
      throw new ApiError(403, 'FORBIDDEN', 'You do not have access to this complaint.');
    }

    const updates: Record<string, unknown> = {
      updatedAt: new Date().toISOString(),
    };
    const nextStatuses: string[] = Array.isArray(existing.statuses)
      ? [...existing.statuses]
      : [existing.status || 'Draft created'];

    if (body.area !== undefined) updates.area = body.area.trim();
    if (body.startedAt !== undefined) updates.startedAt = body.startedAt.trim();
    if (body.impact !== undefined) updates.impact = body.impact;
    if (body.summary !== undefined) {
      updates.summary = body.summary.trim();
      const hazard = checkHazardInText(body.summary);
      if (hazard.hazard) updates.hazardFlag = true;
    }

    if (body.markWhatsappOpened) {
      if (existing.hazardFlag || updates.hazardFlag === true) {
        throw new ApiError(
          400,
          'HAZARD_DETECTED',
          'Cannot mark WhatsApp opened while a safety hazard is flagged.'
        );
      }
      const existingChannels = Array.isArray(existing.channelIds)
        ? (existing.channelIds as string[])
        : [];
      if (!existingChannels.includes('ke_whatsapp')) {
        throw new ApiError(
          400,
          'INVALID_TRANSITION',
          'WhatsApp is not an active channel on this complaint.'
        );
      }
      if (!nextStatuses.includes('WhatsApp opened')) {
        nextStatuses.push('WhatsApp opened');
      }
      updates.status = 'WhatsApp opened';
      updates.statuses = nextStatuses;
    }

    if (body.markUserSent) {
      if (!nextStatuses.includes('WhatsApp opened')) {
        throw new ApiError(
          400,
          'INVALID_TRANSITION',
          'WhatsApp must be opened before marking it sent.'
        );
      }
      if (!nextStatuses.includes('User says sent')) {
        nextStatuses.push('User says sent');
      }
      updates.status = 'User says sent';
      updates.statuses = nextStatuses;
    }

    if (body.userReference !== undefined) {
      const cleaned = body.userReference.trim();
      updates.userReference = cleaned;
      if (!nextStatuses.includes('Reference number added')) {
        nextStatuses.push('Reference number added');
      }
      updates.status = 'Reference number added';
      updates.statuses = nextStatuses;
    }

    await docRef.update(updates);
    if (body.markWhatsappOpened) {
      await recordAuditEvent({
        uid,
        event: 'whatsapp_opened',
        statusCode: 200,
        channelId: 'ke_whatsapp',
      });
    }
    await recordAuditEvent({ uid, event: 'complaint_updated', statusCode: 200 });
    logServerEvent({ event: 'complaint_patch', uid, status: 200 });

    const merged = { id: snap.id, ...existing, ...updates };
    return NextResponse.json({ complaint: merged }, { status: 200 });
  } catch (err) {
    return handleApiError(err, 'complaint_patch', uid);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  let uid: string | null = null;
  try {
    requireAllowedOrigin(request);
    const user = await requireAuth(request);
    uid = user.uid;

    enforceUserAndIpRateLimit({
      request,
      uid,
      scope: 'complaints_delete',
      userLimit: 30,
      ipLimit: 60,
      windowMs: 60_000,
    });

    const { id } = await context.params;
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

    const docRef = db.collection('complaints').doc(id);
    const snap = await docRef.get();
    if (!snap.exists) throw new ApiError(404, 'NOT_FOUND', 'Complaint record not found.');

    if (snap.data()!.uid !== uid) {
      throw new ApiError(403, 'FORBIDDEN', 'You do not have access to this complaint.');
    }

    await docRef.delete();
    await recordAuditEvent({ uid, event: 'complaint_deleted', statusCode: 200 });
    logServerEvent({ event: 'complaint_delete', uid, status: 200 });

    return NextResponse.json({ deleted: true, id }, { status: 200 });
  } catch (err) {
    return handleApiError(err, 'complaint_delete', uid);
  }
}
