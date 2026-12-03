import { NextResponse } from 'next/server';
import { Modality } from '@google/genai';
import { AWAZ_SYSTEM_INSTRUCTION, AWAZ_TOOL_DECLARATIONS } from '@/lib/agent/prompt';
import { recordAuditEvent } from '@/lib/server/audit';
import { requireAuth } from '@/lib/server/auth';
import { getGeminiLiveModels, getMissingGeminiVars, isGeminiConfigured } from '@/lib/server/env';
import { ApiError, handleApiError, logServerEvent } from '@/lib/server/errors';
import { getGeminiAlphaServerClient } from '@/lib/server/gemini';
import { requireAllowedOrigin } from '@/lib/server/origin';
import { enforceUserAndIpRateLimit } from '@/lib/server/rateLimit';

function isModelNotFoundError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  const status =
    typeof err === 'object' && err !== null && 'status' in err
      ? Number((err as { status: unknown }).status)
      : 0;
  return (
    status === 404 ||
    /not[_\s-]?found|unsupported|unknown model|404/i.test(msg)
  );
}

export async function POST(request: Request) {
  let uid: string | null = null;
  try {
    requireAllowedOrigin(request);
    const user = await requireAuth(request);
    uid = user.uid;

    // Limit to 5 Live sessions per user per hour
    enforceUserAndIpRateLimit({
      request,
      uid,
      scope: 'live_session',
      userLimit: 5,
      ipLimit: 15,
      windowMs: 60 * 60 * 1000,
    });

    if (!isGeminiConfigured()) {
      const missing = getMissingGeminiVars();
      throw new ApiError(
        503,
        'NOT_CONFIGURED',
        `Gemini is not configured on the server. Missing: ${missing.join(', ')}`,
        missing
      );
    }

    const ai = getGeminiAlphaServerClient();
    if (!ai) {
      const missing = getMissingGeminiVars();
      throw new ApiError(
        503,
        'NOT_CONFIGURED',
        `Gemini server client unavailable. Missing: ${missing.join(', ')}`,
        missing
      );
    }

    const { primary, fallback } = getGeminiLiveModels();
    const now = Date.now();
    // Strict ephemeral window: 60s to start session, 6 minutes total max lifetime
    const newSessionExpireTime = new Date(now + 60 * 1000).toISOString();
    const expireTime = new Date(now + 6 * 60 * 1000).toISOString();

    const createForModel = async (modelName: string) => {
      return ai.authTokens.create({
        config: {
          uses: 1,
          newSessionExpireTime,
          expireTime,
          liveConnectConstraints: {
            model: modelName,
            config: {
              responseModalities: [Modality.AUDIO],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: 'Zephyr' },
                },
              },
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              realtimeInputConfig: {
                automaticActivityDetection: {},
              },
              systemInstruction: {
                parts: [{ text: AWAZ_SYSTEM_INSTRUCTION }],
              },
              tools: [{ functionDeclarations: AWAZ_TOOL_DECLARATIONS }],
            },
          },
          // Lock all constrained fields so browser cannot alter prompt, model, or tools
          lockAdditionalFields: [],
        },
      });
    };

    let selectedModel = primary;
    let authToken;
    try {
      authToken = await createForModel(primary);
    } catch (err) {
      if (fallback && fallback !== primary && isModelNotFoundError(err)) {
        selectedModel = fallback;
        authToken = await createForModel(fallback);
      } else {
        throw err;
      }
    }

    if (!authToken?.name) {
      throw new ApiError(502, 'EPHEMERAL_TOKEN_FAILED', 'Could not create live session token.');
    }

    await recordAuditEvent({ uid, event: 'live_session_created', statusCode: 201 });
    logServerEvent({ event: 'live_session_created', uid, status: 201 });

    return NextResponse.json(
      {
        token: authToken.name,
        model: selectedModel,
        expiresAt: expireTime,
      },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof ApiError) {
      return handleApiError(err, 'live_session_created', uid);
    }
    const status =
      typeof err === 'object' && err !== null && 'status' in err
        ? Number((err as { status: unknown }).status)
        : 0;
    if (status === 429) {
      return handleApiError(
        new ApiError(429, 'GEMINI_QUOTA', 'Live voice quota reached. Please use text mode.'),
        'live_session_created',
        uid
      );
    }
    return handleApiError(
      new ApiError(502, 'LIVE_SESSION_ERROR', 'Live voice session could not be initialized.'),
      'live_session_created',
      uid
    );
  }
}
