import { NextResponse } from 'next/server';
import { z } from 'zod';
import { checkHazardInText } from '@/lib/hazard';
import { recordAuditEvent } from '@/lib/server/audit';
import { requireAuth } from '@/lib/server/auth';
import { getServerDirectoryLabels } from '@/lib/server/directory';
import { ApiError, handleApiError, logServerEvent } from '@/lib/server/errors';
import { requireAllowedOrigin } from '@/lib/server/origin';
import { enforceUserAndIpRateLimit } from '@/lib/server/rateLimit';
import { parseStrictBody } from '@/lib/server/validate';
import type { ComplaintCategory, ImpactLevel } from '@/types/awaz';

const CategoryEnum = z.enum([
  'power_outage',
  'voltage_problem',
  'transformer_feeder',
  'broken_wire',
  'meter_complaint',
  'billing_complaint',
  'connection_inquiry',
]);

const ImpactEnum = z.enum(['single_home', 'multiple_homes', 'whole_street', 'unknown']);

const ClassifySchema = z
  .object({
    category: CategoryEnum,
    confidence: z.number().min(0).max(1),
    rationale: z.string().max(400).optional(),
  })
  .strict();

const UpdateFieldsSchema = z
  .object({
    category: CategoryEnum.optional(),
    area: z.string().max(200).optional(),
    startedAt: z.string().max(160).optional(),
    impact: ImpactEnum.optional(),
    consumerNumber: z.string().max(40).optional(),
    summary: z.string().max(1000).optional(),
  })
  .strict();

const LookupChannelSchema = z
  .object({
    category: CategoryEnum.optional(),
  })
  .strict();

const ComposeReportSchema = z
  .object({
    category: CategoryEnum,
    area: z.string().min(1).max(200),
    startedAt: z.string().min(1).max(160),
    impact: ImpactEnum,
    consumerNumber: z.string().max(40).optional(),
    summary: z.string().min(1).max(1000),
    language: z.enum(['en', 'ur']).optional(),
  })
  .strict();

const RequestApprovalSchema = z
  .object({
    channelChoice: z.enum(['email', 'whatsapp', 'both']).optional(),
    summaryConfirmedByUser: z.boolean(),
  })
  .strict();

const ReportHazardSchema = z
  .object({
    matchedDescription: z.string().min(1).max(400),
    area: z.string().max(200).optional(),
  })
  .strict();

const CATEGORY_LABELS: Record<ComplaintCategory, string> = {
  power_outage: 'Power outage',
  voltage_problem: 'Voltage problem',
  transformer_feeder: 'Transformer / Feeder problem',
  broken_wire: 'Broken or hanging wire',
  meter_complaint: 'Meter complaint',
  billing_complaint: 'Billing complaint',
  connection_inquiry: 'Connection inquiry',
};

const IMPACT_LABELS: Record<ImpactLevel, string> = {
  single_home: 'One home only',
  multiple_homes: 'Multiple homes',
  whole_street: 'Whole street / block',
  unknown: 'Not provided',
};

export async function POST(
  request: Request,
  context: { params: Promise<{ name: string }> }
) {
  let uid: string | null = null;
  let toolName = 'unknown';

  try {
    requireAllowedOrigin(request);
    const user = await requireAuth(request);
    uid = user.uid;

    enforceUserAndIpRateLimit({
      request,
      uid,
      scope: 'agent_tool',
      userLimit: 60,
      ipLimit: 120,
      windowMs: 60_000,
    });

    const { name } = await context.params;
    toolName = name;

    switch (name) {
      case 'classify_complaint': {
        const args = await parseStrictBody(request, ClassifySchema);
        const hazardCheck = checkHazardInText(args.rationale || '');
        if (hazardCheck.hazard || args.category === 'broken_wire') {
          await recordAuditEvent({ uid, event: 'tool_hazard_detected', statusCode: 200 });
          logServerEvent({ event: 'tool_classify_complaint', uid, status: 200 });
          return NextResponse.json({
            ok: true,
            hazardTriggered: Boolean(hazardCheck.hazard),
            matchedTerm: hazardCheck.matchedTerm,
            updatedFields: {
              category: args.category,
              categoryConfidence: args.confidence,
              ...(hazardCheck.hazard
                ? { hazardDetected: true, hazardNote: hazardCheck.matchedTerm }
                : {}),
            },
          });
        }
        logServerEvent({ event: 'tool_classify_complaint', uid, status: 200 });
        return NextResponse.json({
          ok: true,
          hazardTriggered: false,
          updatedFields: {
            category: args.category,
            categoryConfidence: args.confidence,
          },
        });
      }

      case 'update_complaint_fields': {
        const args = await parseStrictBody(request, UpdateFieldsSchema);
        const combined = [args.area, args.startedAt, args.summary].filter(Boolean).join(' ');
        const hazardCheck = checkHazardInText(combined);
        if (hazardCheck.hazard) {
          await recordAuditEvent({ uid, event: 'tool_hazard_detected', statusCode: 200 });
          return NextResponse.json({
            ok: true,
            hazardTriggered: true,
            matchedTerm: hazardCheck.matchedTerm,
            updatedFields: {
              ...args,
              hazardDetected: true,
              hazardNote: hazardCheck.matchedTerm,
            },
            instruction:
              'Safety hazard detected. Immediately stop normal questions and instruct the user to stay far away and call 118.',
          });
        }
        logServerEvent({ event: 'tool_update_fields', uid, status: 200 });
        return NextResponse.json({
          ok: true,
          hazardTriggered: false,
          updatedFields: args,
        });
      }

      case 'lookup_channel': {
        await parseStrictBody(request, LookupChannelSchema);
        const channels = getServerDirectoryLabels().map(({ id, label, labelUr }) => ({
          channelId: id,
          label,
          labelUr,
        }));
        logServerEvent({ event: 'tool_lookup_channel', uid, status: 200 });
        return NextResponse.json({
          ok: true,
          channels,
        });
      }

      case 'compose_report': {
        const args = await parseStrictBody(request, ComposeReportSchema);
        const hazardCheck = checkHazardInText(`${args.area} ${args.startedAt} ${args.summary}`);
        const categoryLabel = CATEGORY_LABELS[args.category];
        const impactLabel = IMPACT_LABELS[args.impact];
        const consumer = args.consumerNumber?.trim() || 'Not provided';

        const emailSubject = `Electricity Complaint: ${categoryLabel} — ${args.area.trim()}`;
        const emailBody = [
          'Dear Team,',
          '',
          'Please find the electricity complaint details prepared via Awaz-e-Shehr:',
          '',
          `- Category: ${categoryLabel}`,
          `- Area / Location: ${args.area.trim()}`,
          `- Started: ${args.startedAt.trim()}`,
          `- Impact: ${impactLabel}`,
          `- Consumer Number: ${consumer}`,
          `- Hazard Reported: ${hazardCheck.hazard ? 'Yes (Safety alert triggered)' : 'No'}`,
          '',
          `Summary: ${args.summary.trim()}`,
          '',
          'Prepared by the user via Awaz-e-Shehr (independent assistant).',
        ].join('\n');

        const whatsappText = [
          `*Electricity Complaint (${categoryLabel})*`,
          `Area: ${args.area.trim()}`,
          `Started: ${args.startedAt.trim()}`,
          `Impact: ${impactLabel}`,
          `Consumer No: ${consumer}`,
          `Summary: ${args.summary.trim()}`,
        ].join('\n');

        logServerEvent({ event: 'tool_compose_report', uid, status: 200 });
        return NextResponse.json({
          ok: true,
          hazardTriggered: hazardCheck.hazard,
          matchedTerm: hazardCheck.matchedTerm,
          report: {
            emailSubject,
            emailBody,
            whatsappText,
          },
        });
      }

      case 'request_approval': {
        const args = await parseStrictBody(request, RequestApprovalSchema);
        if (!args.summaryConfirmedByUser) {
          return NextResponse.json({
            ok: false,
            openReviewScreen: false,
            message: 'Read back the short summary to the user and confirm before requesting approval.',
          });
        }
        await recordAuditEvent({ uid, event: 'tool_request_approval', statusCode: 200 });
        logServerEvent({ event: 'tool_request_approval', uid, status: 200 });
        return NextResponse.json({
          ok: true,
          openReviewScreen: true,
          channelChoice: args.channelChoice ?? 'email',
          message:
            'Review screen opened. Nothing has been sent yet; wait for the user to tap Approve and Send.',
        });
      }

      case 'report_hazard': {
        const args = await parseStrictBody(request, ReportHazardSchema);
        await recordAuditEvent({ uid, event: 'tool_report_hazard', statusCode: 200 });
        logServerEvent({ event: 'tool_report_hazard', uid, status: 200 });
        return NextResponse.json({
          ok: true,
          hazardTriggered: true,
          matchedTerm: args.matchedDescription,
          updatedFields: {
            hazardDetected: true,
            hazardNote: args.matchedDescription,
            ...(args.area ? { area: args.area } : {}),
          },
          instruction:
            'Safety alert overlay triggered. Do NOT continue normal questions and do NOT send any complaint.',
        });
      }

      default:
        throw new ApiError(400, 'UNKNOWN_TOOL', 'Requested tool is not allowed.');
    }
  } catch (err) {
    return handleApiError(err, `tool_${toolName}`, uid);
  }
}
