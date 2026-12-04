import { NextResponse } from 'next/server';
import { z } from 'zod';
import { AWAZ_SYSTEM_INSTRUCTION, AWAZ_TOOL_DECLARATIONS } from '@/lib/agent/prompt';
import { normalizeChannelIds } from '@/lib/confirmation';
import { checkHazardInText, detectUrduScript } from '@/lib/hazard';
import { requireAuth } from '@/lib/server/auth';
import { getMissingGeminiVars, isGeminiConfigured } from '@/lib/server/env';
import { ApiError, handleApiError, logServerEvent } from '@/lib/server/errors';
import { getGeminiServerClient } from '@/lib/server/gemini';
import { requireAllowedOrigin } from '@/lib/server/origin';
import { ComplaintCategorySchema, ImpactSchema } from '@/lib/server/complaintSchemas';
import { enforceUserAndIpRateLimit } from '@/lib/server/rateLimit';
import { parseStrictBody } from '@/lib/server/validate';
import type { ComplaintFields } from '@/types/awaz';

const AgentTurnSchema = z
  .object({
    input: z.string().min(1).max(2000),
    language: z.enum(['en', 'ur']),
    pendingConfirmation: z
      .object({
        channelIds: z.array(z.enum(['ke_email', 'ke_whatsapp'])).min(1).max(2),
        confirmed: z.boolean(),
        readbackCompleted: z.boolean(),
      })
      .nullable()
      .optional(),
    userDisplayName: z.string().max(120).optional(),
    currentFields: z
      .object({
        category: ComplaintCategorySchema.nullable(),
        categoryConfidence: z.number().nullable(),
        area: z.string().max(200).nullable(),
        startedAt: z.string().max(160).nullable(),
        impact: ImpactSchema.nullable(),
        consumerNumber: z.string().max(40).nullable(),
        hazardDetected: z.boolean(),
        hazardNote: z.string().max(200).nullable(),
        summary: z.string().max(1000).nullable(),
      })
      .strict(),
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
      scope: 'agent_turn',
      userLimit: 40,
      ipLimit: 80,
      windowMs: 60_000,
    });

    const body = await parseStrictBody(request, AgentTurnSchema);

    // Deterministic code-level hazard check always runs before calling the model
    const hazardCheck = checkHazardInText(body.input);
    if (hazardCheck.hazard) {
      logServerEvent({ event: 'agent_turn_hazard', uid, status: 200 });
      return NextResponse.json(
        {
          replyText:
            body.language === 'ur'
              ? 'خطرے کی نشاندہی ہوئی ہے۔ براہ کرم دور رہیں، کسی چیز کو نہ چھوئیں، اور 118 پر کال کریں۔'
              : 'Safety hazard detected. Stay far away, keep others away, do not touch anything, and call 118.',
          replyIsUrdu: body.language === 'ur',
          updatedFields: {
            hazardDetected: true,
            hazardNote: hazardCheck.matchedTerm,
          },
          hazardTriggered: true,
          hazardReason: hazardCheck.matchedTerm ?? 'electrical hazard',
        },
        { status: 200 }
      );
    }

    if (!isGeminiConfigured()) {
      const missing = getMissingGeminiVars();
      throw new ApiError(
        503,
        'NOT_CONFIGURED',
        `Gemini is not configured. Missing: ${missing.join(', ')}`,
        missing
      );
    }

    const ai = getGeminiServerClient();
    if (!ai) {
      const missing = getMissingGeminiVars();
      throw new ApiError(
        503,
        'NOT_CONFIGURED',
        `Gemini client unavailable. Missing: ${missing.join(', ')}`,
        missing
      );
    }

    const contextPrompt = [
      `Preferred UI language: ${body.language === 'ur' ? 'Pakistani Urdu' : 'English / Pakistani Roman Urdu'}.`,
      `Current collected fields JSON: ${JSON.stringify({
        category: body.currentFields.category,
        area: body.currentFields.area,
        startedAt: body.currentFields.startedAt,
        impact: body.currentFields.impact,
        hasConsumerNumber: Boolean(body.currentFields.consumerNumber),
        summary: body.currentFields.summary,
      })}`,
      `Pending send confirmation state: ${JSON.stringify(body.pendingConfirmation ?? null)}`,
      `User message: ${body.input}`,
      'Follow the conversation rules strictly: ask one short question for any missing required field; once collected, read back a short summary and call request_send_confirmation; only call submit_complaint after the user explicitly says yes to sending.',
    ].join('\n');

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: contextPrompt,
      config: {
        systemInstruction: AWAZ_SYSTEM_INSTRUCTION,
        tools: [{ functionDeclarations: AWAZ_TOOL_DECLARATIONS }],
      },
    });

    const updatedFields: Partial<ComplaintFields> = {};
    let hazardTriggered = false;
    let hazardReason: string | undefined;
    let confirmationRequest: { channelIds: ('ke_email' | 'ke_whatsapp')[] } | undefined;
    let submitRequest: { channelIds: ('ke_email' | 'ke_whatsapp')[] } | undefined;

    for (const call of response.functionCalls ?? []) {
      const args = (call.args || {}) as Record<string, unknown>;
      if (call.name === 'classify_complaint' && typeof args.category === 'string') {
        updatedFields.category = args.category as ComplaintFields['category'];
        if (typeof args.confidence === 'number') {
          updatedFields.categoryConfidence = args.confidence;
        }
      } else if (call.name === 'update_complaint_fields') {
        if (typeof args.category === 'string') {
          updatedFields.category = args.category as ComplaintFields['category'];
        }
        if (typeof args.area === 'string') updatedFields.area = args.area;
        if (typeof args.startedAt === 'string') updatedFields.startedAt = args.startedAt;
        if (typeof args.impact === 'string') {
          updatedFields.impact = args.impact as ComplaintFields['impact'];
        }
        if (typeof args.consumerNumber === 'string') {
          updatedFields.consumerNumber = args.consumerNumber;
        }
        if (typeof args.summary === 'string') updatedFields.summary = args.summary;
      } else if (call.name === 'compose_report' && typeof args.summary === 'string') {
        updatedFields.summary = args.summary;
      } else if (call.name === 'request_send_confirmation') {
        const channels = Array.isArray(args.channelIds)
          ? (args.channelIds as string[])
          : ['ke_email'];
        confirmationRequest = {
          channelIds: normalizeChannelIds(channels),
        };
      } else if (call.name === 'submit_complaint') {
        const channels = Array.isArray(args.channelIds)
          ? (args.channelIds as string[])
          : body.pendingConfirmation?.channelIds ?? ['ke_email'];
        submitRequest = {
          channelIds: normalizeChannelIds(channels),
        };
      } else if (call.name === 'report_hazard') {
        hazardTriggered = true;
        hazardReason =
          typeof args.matchedDescription === 'string'
            ? args.matchedDescription
            : 'electrical hazard';
        updatedFields.hazardDetected = true;
        updatedFields.hazardNote = hazardReason;
      }
    }

    // Safety guard: never emit submitRequest alongside a hazard
    if (hazardTriggered) {
      confirmationRequest = undefined;
      submitRequest = undefined;
    }

    const replyText =
      response.text?.trim() ||
      (hazardTriggered
        ? 'Stay far away, keep others away, do not touch anything, and call 118 immediately.'
        : body.language === 'ur'
        ? 'شکریہ۔ براہ کرم مزید تفصیل بتائیں۔'
        : 'Thank you. Could you share the next detail?');

    // Re-check model output for hazard keywords defensively
    const outHazard = checkHazardInText(JSON.stringify(updatedFields));
    if (outHazard.hazard) {
      hazardTriggered = true;
      hazardReason = outHazard.matchedTerm ?? undefined;
      updatedFields.hazardDetected = true;
      updatedFields.hazardNote = outHazard.matchedTerm;
      confirmationRequest = undefined;
      submitRequest = undefined;
    }

    logServerEvent({ event: 'agent_turn', uid, status: 200 });

    return NextResponse.json(
      {
        replyText,
        replyIsUrdu: detectUrduScript(replyText),
        updatedFields,
        hazardTriggered,
        hazardReason,
        ...(confirmationRequest ? { confirmationRequest } : {}),
        ...(submitRequest ? { submitRequest } : {}),
      },
      { status: 200 }
    );
  } catch (err) {
    return handleApiError(err, 'agent_turn', uid);
  }
}
