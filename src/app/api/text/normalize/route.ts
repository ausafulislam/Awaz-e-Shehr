import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { hasArabicScript, hasDevanagari } from '@/lib/script';
import { requireAuth } from '@/lib/server/auth';
import { getGeminiTextModels, getMissingGeminiVars } from '@/lib/server/env';
import { ApiError, handleApiError } from '@/lib/server/errors';
import { getGeminiServerClient } from '@/lib/server/gemini';
import { requireAllowedOrigin } from '@/lib/server/origin';
import { enforceUserAndIpRateLimit } from '@/lib/server/rateLimit';
import { parseStrictBody } from '@/lib/server/validate';

const NormalizeSchema = z
  .object({
    text: z.string().trim().min(1).max(600),
    target: z.enum(['urdu', 'roman']),
  })
  .strict();

const MAX_CACHE_ENTRIES = 500;
const normalizedCache = new Map<string, string>();

function cacheHash(target: string, text: string): string {
  return crypto.createHash('sha256').update(`${target}:${text}`).digest('hex');
}

function setCached(key: string, value: string): void {
  if (normalizedCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = normalizedCache.keys().next().value;
    if (oldest) normalizedCache.delete(oldest);
  }
  normalizedCache.set(key, value);
}

function isModelNotFoundError(err: unknown): boolean {
  const status =
    typeof err === 'object' && err !== null && 'status' in err
      ? Number((err as { status: unknown }).status)
      : 0;
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return status === 404 || /NOT_FOUND|404|not found|not supported/i.test(msg);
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
      scope: 'text_normalize',
      userLimit: 60,
      ipLimit: 120,
      windowMs: 60_000,
    });

    const parsed = await parseStrictBody(request, NormalizeSchema, 8 * 1024);
    const key = cacheHash(parsed.target, parsed.text);
    const cached = normalizedCache.get(key);
    if (cached) {
      return NextResponse.json(
        {
          text: cached,
          isUrdu: hasArabicScript(cached),
          cached: true,
        },
        { status: 200 }
      );
    }

    const ai = getGeminiServerClient();
    if (!ai) {
      const missing = getMissingGeminiVars();
      throw new ApiError(
        503,
        'NOT_CONFIGURED',
        `Gemini API is not configured on the server. Missing: ${missing.join(', ')}`,
        missing
      );
    }

    const scriptInstruction =
      parsed.target === 'urdu'
        ? 'Urdu script (Perso-Arabic / Nastaliq)'
        : 'Roman Urdu (Latin letters)';

    const prompt = [
      `Rewrite the exact input below into ${scriptInstruction}.`,
      'Rules:',
      '- Do NOT translate the meaning.',
      '- Do NOT add, remove, or summarize words.',
      '- Keep English words in standard Latin spelling.',
      '- NEVER output Devanagari script characters.',
      '- Output ONLY the rewritten text and nothing else.',
      '',
      `Input: ${parsed.text}`,
    ].join('\n');

    const { primary, fallback } = getGeminiTextModels();

    const runModel = async (model: string): Promise<string> => {
      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction:
            'You are a strict script converter for Pakistani Urdu, Roman Urdu, and English. Preserve exact wording; never translate; never emit Devanagari.',
        },
      });
      return (response.text ?? '').trim();
    };

    let outputText = '';
    try {
      outputText = await runModel(primary);
    } catch (err) {
      if (isModelNotFoundError(err) && fallback && fallback !== primary) {
        outputText = await runModel(fallback);
      } else {
        throw err;
      }
    }

    const cleaned = outputText.replace(/^["'`]+|["'`]+$/g, '').trim();
    if (!cleaned || hasDevanagari(cleaned)) {
      const fallbackSafe = hasDevanagari(parsed.text) ? '...' : parsed.text;
      return NextResponse.json(
        {
          text: fallbackSafe,
          isUrdu: hasArabicScript(fallbackSafe),
        },
        { status: 200 }
      );
    }

    setCached(key, cleaned);

    return NextResponse.json(
      {
        text: cleaned,
        isUrdu: hasArabicScript(cleaned),
      },
      { status: 200 }
    );
  } catch (err) {
    return handleApiError(err, 'text_normalize', uid);
  }
}
