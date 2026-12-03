import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { checkHazardInText } from '@/lib/hazard';
import { consumeApprovalToken } from '@/lib/server/approval';
import { recordAuditEvent } from '@/lib/server/audit';
import { requireAuth } from '@/lib/server/auth';
import { getServerDirectoryDestination } from '@/lib/server/directory';
import { getMissingFirebaseAdminVars } from '@/lib/server/env';
import { ApiError, handleApiError, logServerEvent } from '@/lib/server/errors';
import { getAdminDb } from '@/lib/server/firebaseAdmin';
import { maskConsumerRef } from '@/lib/server/mask';
import { requireAllowedOrigin } from '@/lib/server/origin';
import { enforceUserAndIpRateLimit } from '@/lib/server/rateLimit';
import { parseStrictBody } from '@/lib/server/validate';

const ComplaintCategorySchema = z.enum([
  'power_outage',
  'voltage_problem',
  'transformer_feeder',
  'broken_wire',
  'meter_complaint',
  'billing_complaint',
  'connection_inquiry',
]);

const ImpactSchema = z.enum(['single_home', 'multiple_homes', 'whole_street', 'unknown']);

const TranscriptItemSchema = z
  .object({
    sender: z.enum(['user', 'agent', 'system']),
    text: z.string().max(1500),
    isUrdu: z.boolean().optional(),
    timestamp: z.string().max(64),
  })
  .strict();

const ComplaintPayloadSchema = z
  .object({
    category: ComplaintCategorySchema,
    categoryConfidence: z.number().min(0).max(1),
    area: z.string().min(1).max(200),
    startedAt: z.string().min(1).max(160),
    impact: ImpactSchema,
    consumerNumber: z.string().max(40).nullable().optional(),
    consumerRefMasked: z.string().max(40).nullable().optional(),
    hazardFlag: z.boolean().optional(),
    summary: z.string().min(1).max(1000),
    reportText: z.string().min(1).max(6000),
    emailSubject: z.string().max(300).optional(),
    channelChoice: z.enum(['email', 'whatsapp', 'both']),
    channelIds: z.array(z.enum(['ke_email', 'ke_whatsapp'])).min(1).max(2),
    saveTranscriptOptIn: z.boolean().optional(),
    transcript: z.array(TranscriptItemSchema).max(60).optional(),
  })
  .strict();

const WhatsAppLinkSchema = z
  .object({
    channelId: z.literal('ke_whatsapp'),
    text: z.string().min(1).max(6000),
    approvalToken: z.string().min(10).max(2048),
    complaintId: z.string().max(120).optional(),
    complaintPayload: ComplaintPayloadSchema.optional(),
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
      scope: 'whatsapp_link',
      userLimit: 30,
      ipLimit: 60,
      windowMs: 60_000,
    });

    const parsed = await parseStrictBody(request, WhatsAppLinkSchema, 48 * 1024);

    const hazard = checkHazardInText(parsed.text);
    if (hazard.hazard) {
      throw new ApiError(
        400,
        'HAZARD_DETECTED',
        'Electrical hazard detected. Opening WhatsApp is paused—please call emergency helpline 118.'
      );
    }

    await consumeApprovalToken({
      token: parsed.approvalToken,
      uid,
      channelId: 'ke_whatsapp',
      subject: '',
      body: parsed.text,
    });

    const destination = getServerDirectoryDestination('ke_whatsapp');
    const cleanNumber = destination.value.replace(/[^0-9]/g, '');
    if (!cleanNumber) {
      throw new ApiError(500, 'DIRECTORY_ERROR', 'Invalid WhatsApp directory number.');
    }

    const url = `https://wa.me/${cleanNumber}?text=${encodeURIComponent(parsed.text)}`;
    const status = 'WhatsApp opened' as const;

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

    let savedComplaint: Record<string, unknown> | undefined;
    const now = new Date().toISOString();

    if (db) {
      if (parsed.complaintId) {
        const ref = db.collection('complaints').doc(parsed.complaintId);
        const snap = await ref.get();
        if (snap.exists && snap.data()?.uid === uid) {
          const existingStatuses = Array.isArray(snap.data()?.statuses)
            ? (snap.data()?.statuses as string[])
            : ['Draft created'];
          const nextStatuses = existingStatuses.includes(status)
            ? existingStatuses
            : [...existingStatuses, status];
          await ref.update({
            status,
            statuses: nextStatuses,
            updatedAt: now,
          });
          savedComplaint = {
            ...(snap.data() as Record<string, unknown>),
            id: snap.id,
            status,
            statuses: nextStatuses,
            updatedAt: now,
          };
        }
      } else if (parsed.complaintPayload) {
        const p = parsed.complaintPayload;
        const id = `cmp_${crypto.randomUUID()}`;
        const consumerRefMasked =
          maskConsumerRef(p.consumerNumber) ?? maskConsumerRef(p.consumerRefMasked);

        let savedTranscript: z.infer<typeof TranscriptItemSchema>[] | undefined;
        if (p.saveTranscriptOptIn && p.transcript && p.transcript.length > 0) {
          const userSnap = await db.collection('users').doc(uid).get();
          if (userSnap.exists && userSnap.data()?.saveTranscriptOptIn === true) {
            savedTranscript = p.transcript;
          }
        }

        const statuses = ['Draft created', status];
        const docData: Record<string, unknown> = {
          schemaVersion: 1,
          uid,
          category: p.category,
          categoryConfidence: p.categoryConfidence,
          area: p.area.trim(),
          startedAt: p.startedAt.trim(),
          impact: p.impact,
          consumerRefMasked: consumerRefMasked ?? null,
          hazardFlag: Boolean(p.hazardFlag),
          summary: p.summary.trim(),
          reportText: p.reportText.trim(),
          emailSubject: p.emailSubject?.trim() || null,
          channelChoice: p.channelChoice,
          channelId: p.channelIds[0],
          channelIds: p.channelIds,
          status,
          statuses,
          gmailMessageId: null,
          userReference: null,
          createdAt: now,
          updatedAt: now,
        };
        if (savedTranscript) {
          docData.transcript = savedTranscript;
        }

        await db.collection('complaints').doc(id).set(docData);
        savedComplaint = {
          id,
          uid,
          category: docData.category,
          categoryConfidence: docData.categoryConfidence,
          area: docData.area,
          startedAt: docData.startedAt,
          impact: docData.impact,
          consumerRefMasked: docData.consumerRefMasked,
          hazardFlag: docData.hazardFlag,
          summary: docData.summary,
          reportText: docData.reportText,
          emailSubject: docData.emailSubject ?? undefined,
          channelChoice: docData.channelChoice,
          channelIds: docData.channelIds,
          status: docData.status,
          statuses: docData.statuses,
          createdAt: now,
          updatedAt: now,
        };
      }
    }

    await recordAuditEvent({
      uid,
      event: 'whatsapp_opened',
      statusCode: 200,
      channelId: 'ke_whatsapp',
    });
    logServerEvent({ event: 'whatsapp_link', uid, status: 200 });

    return NextResponse.json(
      {
        url,
        status,
        ...(savedComplaint ? { complaint: savedComplaint } : {}),
      },
      { status: 200 }
    );
  } catch (err) {
    return handleApiError(err, 'whatsapp_link', uid);
  }
}
