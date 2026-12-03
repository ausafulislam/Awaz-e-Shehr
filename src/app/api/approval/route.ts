import { NextResponse } from 'next/server';
import { z } from 'zod';
import { checkHazardInText } from '@/lib/hazard';
import { issueApprovalToken } from '@/lib/server/approval';
import { recordAuditEvent } from '@/lib/server/audit';
import { requireAuth } from '@/lib/server/auth';
import { ApiError, handleApiError, logServerEvent } from '@/lib/server/errors';
import { requireAllowedOrigin } from '@/lib/server/origin';
import { enforceUserAndIpRateLimit } from '@/lib/server/rateLimit';
import { parseStrictBody } from '@/lib/server/validate';

const ApprovalRequestSchema = z
  .object({
    channelId: z.enum(['ke_email', 'ke_whatsapp']),
    subject: z.string().max(300).default(''),
    body: z.string().min(1).max(6000),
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
      scope: 'approval_issue',
      userLimit: 30,
      ipLimit: 60,
      windowMs: 60_000,
    });

    const parsed = await parseStrictBody(request, ApprovalRequestSchema, 16 * 1024);

    // Enforce safety guard: never issue send approval if hazard terms are present
    const hazard = checkHazardInText(`${parsed.subject}\n${parsed.body}`);
    if (hazard.hazard) {
      throw new ApiError(
        400,
        'HAZARD_DETECTED',
        'Electrical hazard detected. Sending is paused—please call emergency helpline 118.'
      );
    }

    const issued = await issueApprovalToken({
      uid,
      channelId: parsed.channelId,
      subject: parsed.subject,
      body: parsed.body,
    });

    await recordAuditEvent({
      uid,
      event: 'approval_issued',
      statusCode: 200,
      channelId: parsed.channelId,
    });
    logServerEvent({ event: 'approval_issue', uid, status: 200 });

    return NextResponse.json(issued, { status: 200 });
  } catch (err) {
    return handleApiError(err, 'approval_issue', uid);
  }
}
