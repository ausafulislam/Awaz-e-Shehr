import { NextResponse } from 'next/server';
import { z } from 'zod';
import { checkHazardInText } from '@/lib/hazard';
import { hasArabicScript, hasDevanagari } from '@/lib/script';
import { recordAuditEvent } from '@/lib/server/audit';
import { requireAuth } from '@/lib/server/auth';
import { getServerDirectoryLabels } from '@/lib/server/directory';
import { getGeminiTextModels } from '@/lib/server/env';
import { ApiError, handleApiError, logServerEvent } from '@/lib/server/errors';
import { getGeminiServerClient } from '@/lib/server/gemini';
import { requireAllowedOrigin } from '@/lib/server/origin';
import { ComplaintCategorySchema, ImpactSchema } from '@/lib/server/complaintSchemas';
import { enforceUserAndIpRateLimit } from '@/lib/server/rateLimit';
import { parseStrictBody } from '@/lib/server/validate';
import type { ComplaintCategory, ImpactLevel } from '@/types/awaz';

const ClassifySchema = z
  .object({
    category: ComplaintCategorySchema,
    confidence: z.number().min(0).max(1),
    rationale: z.string().max(400).optional(),
  })
  .strict();

const UpdateFieldsSchema = z
  .object({
    category: ComplaintCategorySchema.optional(),
    area: z.string().max(200).optional(),
    startedAt: z.string().max(160).optional(),
    impact: ImpactSchema.optional(),
    consumerNumber: z.string().max(40).optional(),
    summary: z.string().max(1000).optional(),
  })
  .strict();

const LookupChannelSchema = z
  .object({
    category: ComplaintCategorySchema.optional(),
  })
  .strict();

const ComposeReportSchema = z
  .object({
    category: ComplaintCategorySchema,
    area: z.string().min(1).max(200),
    startedAt: z.string().min(1).max(160),
    impact: ImpactSchema,
    consumerNumber: z.string().max(40).nullable().optional(),
    summary: z.string().min(1).max(1000),
    language: z.enum(['en', 'ur']).optional(),
  })
  .strict();

const ChannelIdsArraySchema = z
  .array(z.enum(['ke_email', 'ke_whatsapp']))
  .min(1)
  .max(2);

const RequestSendConfirmationSchema = z
  .object({
    channelIds: ChannelIdsArraySchema.default(['ke_email']),
  })
  .strict();

const SubmitComplaintSchema = z
  .object({
    channelIds: ChannelIdsArraySchema.default(['ke_email']),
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

async function ensureEnglishFieldsForReport(input: {
  categoryLabel: string;
  area: string;
  startedAt: string;
  impactLabel: string;
  summary: string;
}): Promise<{ area: string; startedAt: string; summary: string }> {
  const needsTranslation = [input.area, input.startedAt, input.summary].some(
    (v) => hasArabicScript(v) || hasDevanagari(v)
  );
  if (!needsTranslation) {
    return {
      area: input.area.trim(),
      startedAt: input.startedAt.trim(),
      summary: input.summary.trim(),
    };
  }

  const ai = getGeminiServerClient();
  if (!ai) {
    return {
      area: input.area.trim(),
      startedAt: input.startedAt.trim(),
      summary: `${input.categoryLabel} reported (${input.impactLabel.toLowerCase()}).`,
    };
  }

  const { primary, fallback } = getGeminiTextModels();
  const prompt = [
    'Convert these Karachi electricity complaint fields into clear, polite English in Latin letters.',
    'Transliterate Karachi neighborhood/block names cleanly into standard Latin spelling (e.g. Gulshan-e-Iqbal, Block 13-D).',
    'Never invent missing facts. Return strictly a JSON object with keys "area", "startedAt", "summary".',
    JSON.stringify({
      area: input.area,
      startedAt: input.startedAt,
      summary: input.summary,
    }),
  ].join('\n');

  const callModel = async (model: string) => {
    const res = await ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
      },
    });
    return JSON.parse((res.text ?? '').trim()) as {
      area?: string;
      startedAt?: string;
      summary?: string;
    };
  };

  try {
    let parsed: { area?: string; startedAt?: string; summary?: string };
    try {
      parsed = await callModel(primary);
    } catch {
      parsed = await callModel(fallback);
    }
    return {
      area: parsed.area?.trim() || input.area.trim(),
      startedAt: parsed.startedAt?.trim() || input.startedAt.trim(),
      summary: parsed.summary?.trim() || input.summary.trim(),
    };
  } catch {
    return {
      area: input.area.trim(),
      startedAt: input.startedAt.trim(),
      summary: input.summary.trim(),
    };
  }
}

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

        const english = await ensureEnglishFieldsForReport({
          categoryLabel,
          area: args.area,
          startedAt: args.startedAt,
          impactLabel,
          summary: args.summary,
        });

        const signOffName = user.name?.trim() || 'Resident';
        const emailSubject = `Electricity Complaint: ${categoryLabel} — ${english.area}`;
        const emailBody = [
          'Dear Team,',
          '',
          'Please find the electricity complaint details below:',
          '',
          `- Category: ${categoryLabel}`,
          `- Area / Location: ${english.area}`,
          `- Started: ${english.startedAt}`,
          `- Impact: ${impactLabel}`,
          `- Consumer Number: ${consumer}`,
          `- Hazard Reported: ${hazardCheck.hazard ? 'Yes (Safety alert triggered)' : 'No'}`,
          '',
          `Summary: ${english.summary}`,
          '',
          'Regards,',
          signOffName,
          '',
          'Prepared via Awaz-e-Shehr (independent assistant).',
        ].join('\n');

        const whatsappText = [
          `*Electricity Complaint (${categoryLabel})*`,
          `Area: ${english.area}`,
          `Started: ${english.startedAt}`,
          `Impact: ${impactLabel}`,
          `Consumer No: ${consumer}`,
          `Summary: ${english.summary}`,
          '',
          `Regards, ${signOffName}`,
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

      case 'request_send_confirmation': {
        const args = await parseStrictBody(request, RequestSendConfirmationSchema);
        const deduped = Array.from(new Set(args.channelIds));
        await recordAuditEvent({ uid, event: 'tool_request_send_confirmation', statusCode: 200 });
        logServerEvent({ event: 'tool_request_send_confirmation', uid, status: 200 });
        return NextResponse.json({
          ok: true,
          awaitingConfirmation: true,
          channelIds: deduped,
          message:
            'Confirmation prompt opened. Ask the user to confirm sending and wait for their explicit yes before calling submit_complaint.',
        });
      }

      case 'submit_complaint': {
        const args = await parseStrictBody(request, SubmitComplaintSchema);
        const deduped = Array.from(new Set(args.channelIds));
        await recordAuditEvent({ uid, event: 'tool_submit_complaint', statusCode: 200 });
        logServerEvent({ event: 'tool_submit_complaint', uid, status: 200 });
        return NextResponse.json({
          ok: true,
          channelIds: deduped,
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
