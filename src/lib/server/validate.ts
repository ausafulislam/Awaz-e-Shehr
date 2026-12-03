import type { ZodType } from 'zod';
import { ApiError } from './errors';

const DEFAULT_MAX_BYTES = 32 * 1024; // 32 KB

/**
 * Reads a bounded JSON request body and validates strictly with Zod (rejects unknown fields).
 */
export async function parseStrictBody<T>(
  request: Request,
  schema: ZodType<T>,
  maxBytes: number = DEFAULT_MAX_BYTES
): Promise<T> {
  const contentLength = request.headers.get('content-length');
  if (contentLength && Number(contentLength) > maxBytes) {
    throw new ApiError(413, 'PAYLOAD_TOO_LARGE', 'Request payload exceeds maximum allowed size.');
  }

  let rawText = '';
  try {
    rawText = await request.text();
  } catch {
    throw new ApiError(400, 'INVALID_BODY', 'Could not read request body.');
  }

  if (Buffer.byteLength(rawText, 'utf8') > maxBytes) {
    throw new ApiError(413, 'PAYLOAD_TOO_LARGE', 'Request payload exceeds maximum allowed size.');
  }

  let json: unknown;
  try {
    json = rawText ? JSON.parse(rawText) : {};
  } catch {
    throw new ApiError(400, 'INVALID_JSON', 'Request body must be valid JSON.');
  }

  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Invalid request fields provided.');
  }

  return parsed.data;
}
