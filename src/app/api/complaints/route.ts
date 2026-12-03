import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { checkHazardInText } from '@/lib/hazard';
import { recordAuditEvent } from '@/lib/server/audit';
import { requireAuth } from '@/lib/server/auth';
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

const StatusLabelSchema = z.enum([
  'Draft created',
  'Draft saved in your Gmail',
  'Email sent from your Gmail',
  'WhatsApp opened',
  'User says sent',
  'Reference number added',
]);

const TranscriptItemSchema = z
  .object({
    sender: z.enum(['user', 'agent', 'system']),
    text: z.string().max(1500),
    isUrdu: z.boolean().optional(),
    timestamp: z.string().max(64),
  })
  .strict();

const CreateComplaintSchema = z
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
    status: StatusLabelSchema,
    statuses: z.array(StatusLabelSchema).min(1).max(6),
    gmailMessageId: z.string().max(160).nullable().optional(),
    userReference: z.string().max(100).nullable().optional(),
    saveTranscriptOptIn: z.boolean().optional(),
    transcript: z.array(TranscriptItemSchema).max(60).optional(),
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
      scope: 'complaints_list',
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

    // Query on single-field `uid` index only (avoids composite index FAILED_PRECONDITION 500)
    const snapshot = await db
      .collection('complaints')
      .where('uid', '==', uid)
      .limit(200)
      .get();

    const complaints = snapshot.docs
      .map((doc) => {
        const data = doc.data();
        const toIso = (val: unknown): string => {
          if (typeof val === 'string') return val;
          if (
            typeof val === 'object' &&
            val !== null &&
            'toDate' in val &&
            typeof (val as { toDate?: unknown }).toDate === 'function'
          ) {
            return (val as { toDate: () => Date }).toDate().toISOString();
          }
          return '';
        };
        return {
          id: doc.id,
          uid: data.uid,
          category: data.category,
          categoryConfidence: data.categoryConfidence ?? 0.9,
          area: data.area,
          startedAt: data.startedAt,
          impact: data.impact,
          consumerRefMasked: data.consumerRefMasked ?? null,
          hazardFlag: Boolean(data.hazardFlag),
          summary: data.summary,
          reportText: data.reportText,
          emailSubject: data.emailSubject ?? undefined,
          channelChoice: data.channelChoice,
          channelIds: Array.isArray(data.channelIds) ? data.channelIds : ['ke_email'],
          status: data.status,
          statuses: Array.isArray(data.statuses) ? data.statuses : [data.status],
          gmailMessageId: data.gmailMessageId ?? undefined,
          userReference: data.userReference ?? undefined,
          createdAt: toIso(data.createdAt),
          updatedAt: toIso(data.updatedAt),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 50);

    logServerEvent({ event: 'complaints_list', uid, status: 200 });
    return NextResponse.json({ complaints }, { status: 200 });
  } catch (err) {
    return handleApiError(err, 'complaints_list', uid);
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
      scope: 'complaints_create',
      userLimit: 20,
      ipLimit: 40,
      windowMs: 60_000,
    });

    const body = await parseStrictBody(request, CreateComplaintSchema, 48 * 1024);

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

    // Deterministic server-side hazard re-verification
    const hazardCheck = checkHazardInText(`${body.summary}\n${body.reportText}`);
    const hazardFlag = Boolean(body.hazardFlag || hazardCheck.hazard);
    const consumerRefMasked =
      maskConsumerRef(body.consumerNumber) ?? maskConsumerRef(body.consumerRefMasked);

    const now = new Date().toISOString();
    const id = `cmp_${crypto.randomUUID()}`;

    // Store transcript ONLY if user explicitly opted in on consent
    let savedTranscript: z.infer<typeof TranscriptItemSchema>[] | undefined;
    if (body.saveTranscriptOptIn && body.transcript && body.transcript.length > 0) {
      const userSnap = await db.collection('users').doc(uid).get();
      if (userSnap.exists && userSnap.data()?.saveTranscriptOptIn === true) {
        savedTranscript = body.transcript;
      }
    }

    // Server sets truthful initial status when created directly as a draft
    const initialStatus =
      body.status === 'Draft created' ||
      body.status === 'Draft saved in your Gmail' ||
      body.status === 'WhatsApp opened'
        ? body.status
        : 'Draft created';

    const statuses = Array.from(new Set(['Draft created', initialStatus])) as z.infer<
      typeof StatusLabelSchema
    >[];

    const docData: Record<string, unknown> = {
      schemaVersion: 1,
      uid,
      category: body.category,
      categoryConfidence: body.categoryConfidence,
      area: body.area.trim(),
      startedAt: body.startedAt.trim(),
      impact: body.impact,
      consumerRefMasked: consumerRefMasked ?? null,
      hazardFlag,
      summary: body.summary.trim(),
      reportText: body.reportText.trim(),
      emailSubject: body.emailSubject?.trim() || null,
      channelChoice: body.channelChoice,
      channelId: body.channelIds[0],
      channelIds: body.channelIds,
      status: initialStatus,
      statuses,
      gmailMessageId: body.gmailMessageId ?? null,
      userReference: body.userReference ?? null,
      createdAt: now,
      updatedAt: now,
    };

    if (savedTranscript) {
      docData.transcript = savedTranscript;
    }

    await db.collection('complaints').doc(id).set(docData);
    await recordAuditEvent({ uid, event: 'complaint_created', statusCode: 201 });
    logServerEvent({ event: 'complaints_create', uid, status: 201 });

    return NextResponse.json(
      {
        complaint: {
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
          gmailMessageId: docData.gmailMessageId ?? undefined,
          userReference: docData.userReference ?? undefined,
          createdAt: now,
          updatedAt: now,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err, 'complaints_create', uid);
  }
}
