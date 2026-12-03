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

const GmailSendSchema = z
  .object({
    channelId: z.literal('ke_email'),
    subject: z.string().min(1).max(300),
    body: z.string().min(1).max(6000),
    mode: z.enum(['send', 'draft']).default('send'),
    approvalToken: z.string().min(10).max(2048).optional(),
    complaintId: z.string().max(120).optional(),
    complaintPayload: ComplaintPayloadSchema.optional(),
  })
  .strict();

function stripHeaderInjection(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim();
}

function wrapBase64(b64: string): string {
  return b64.match(/.{1,76}/g)?.join('\r\n') ?? b64;
}

function buildRawRfc2822Message(params: {
  to: string;
  subject: string;
  body: string;
}): string {
  const safeTo = stripHeaderInjection(params.to);
  const safeSubject = stripHeaderInjection(params.subject);
  const encodedSubject = `=?UTF-8?B?${Buffer.from(safeSubject, 'utf8').toString('base64')}?=`;
  const encodedBody = wrapBase64(Buffer.from(params.body, 'utf8').toString('base64'));

  const mime = [
    `To: ${safeTo}`,
    `Subject: ${encodedSubject}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    encodedBody,
  ].join('\r\n');

  return Buffer.from(mime, 'utf8').toString('base64url');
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
      scope: 'gmail_send',
      userLimit: 15,
      ipLimit: 30,
      windowMs: 60_000,
    });

    // Read short-lived Gmail OAuth token from header; never log or persist it
    const gmailToken = request.headers.get('x-gmail-token')?.trim() || '';
    if (!gmailToken) {
      throw new ApiError(
        401,
        'GMAIL_REAUTH_REQUIRED',
        'Gmail permission is missing or expired. Please connect Gmail and try again.'
      );
    }

    const parsed = await parseStrictBody(request, GmailSendSchema, 48 * 1024);

    // Deterministic safety check before sending/saving draft
    const hazard = checkHazardInText(`${parsed.subject}\n${parsed.body}`);
    if (hazard.hazard) {
      throw new ApiError(
        400,
        'HAZARD_DETECTED',
        'Electrical hazard detected. Sending is paused—please call emergency helpline 118.'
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

    if (parsed.mode === 'send') {
      if (!parsed.approvalToken) {
        throw new ApiError(
          403,
          'INVALID_APPROVAL',
          'Human approval token is required before sending an email.'
        );
      }
      await consumeApprovalToken({
        token: parsed.approvalToken,
        uid,
        channelId: 'ke_email',
        subject: parsed.subject,
        body: parsed.body,
      });
    }

    const destination = getServerDirectoryDestination('ke_email');
    const raw = buildRawRfc2822Message({
      to: destination.value,
      subject: parsed.subject,
      body: parsed.body,
    });

    const gmailEndpoint =
      parsed.mode === 'draft'
        ? 'https://gmail.googleapis.com/gmail/v1/users/me/drafts'
        : 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send';

    const gmailPayload = parsed.mode === 'draft' ? { message: { raw } } : { raw };

    const gmailRes = await fetch(gmailEndpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${gmailToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(gmailPayload),
      cache: 'no-store',
    });

    if (gmailRes.status === 401 || gmailRes.status === 403) {
      await recordAuditEvent({
        uid,
        event: parsed.mode === 'draft' ? 'gmail_draft_auth_error' : 'gmail_send_auth_error',
        statusCode: 401,
        channelId: 'ke_email',
      });
      throw new ApiError(
        401,
        'GMAIL_REAUTH_REQUIRED',
        'Gmail permission expired or was declined. Reconnect Gmail or use WhatsApp instead.'
      );
    }

    if (gmailRes.status === 429) {
      throw new ApiError(
        429,
        'RATE_LIMITED',
        'Gmail is temporarily rate limiting requests. Please try again shortly.'
      );
    }

    if (!gmailRes.ok) {
      await recordAuditEvent({
        uid,
        event: parsed.mode === 'draft' ? 'gmail_draft_failed' : 'gmail_send_failed',
        statusCode: 502,
        channelId: 'ke_email',
      });
      throw new ApiError(
        502,
        'GMAIL_UPSTREAM_ERROR',
        'Gmail could not process the message right now. You can use WhatsApp or copy the report.'
      );
    }

    const gmailJson = (await gmailRes.json()) as {
      id?: string;
      message?: { id?: string };
    };
    const resultId = gmailJson.id || gmailJson.message?.id || `gmail_${crypto.randomUUID()}`;
    const gmailMessageId =
      parsed.mode === 'draft' ? gmailJson.message?.id || resultId : resultId;

    const status =
      parsed.mode === 'draft' ? 'Draft saved in your Gmail' : 'Email sent from your Gmail';

    let savedComplaint: Record<string, unknown> | undefined;
    const now = new Date().toISOString();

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
          gmailMessageId,
          updatedAt: now,
        });
        savedComplaint = {
          ...(snap.data() as Record<string, unknown>),
          id: snap.id,
          status,
          statuses: nextStatuses,
          gmailMessageId,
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
        emailSubject: p.emailSubject?.trim() || parsed.subject,
        channelChoice: p.channelChoice,
        channelId: p.channelIds[0],
        channelIds: p.channelIds,
        status,
        statuses,
        gmailMessageId,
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
        gmailMessageId,
        createdAt: now,
        updatedAt: now,
      };
    }

    await recordAuditEvent({
      uid,
      event: parsed.mode === 'draft' ? 'gmail_draft_saved' : 'gmail_sent',
      statusCode: 200,
      channelId: 'ke_email',
    });
    logServerEvent({
      event: parsed.mode === 'draft' ? 'gmail_draft_saved' : 'gmail_sent',
      uid,
      status: 200,
    });

    return NextResponse.json(
      {
        ...(parsed.mode === 'draft' ? { draftId: resultId } : { messageId: resultId }),
        status,
        ...(savedComplaint ? { complaint: savedComplaint } : {}),
      },
      { status: 200 }
    );
  } catch (err) {
    return handleApiError(err, 'gmail_send', uid);
  }
}
