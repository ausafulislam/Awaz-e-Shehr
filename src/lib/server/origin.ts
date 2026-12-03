import { ApiError } from './errors';

function parseAllowedOrigins(): Set<string> {
  const allowed = new Set<string>();
  const raw = process.env.ALLOWED_ORIGINS || '';
  for (const item of raw.split(',')) {
    const trimmed = item.trim().replace(/\/+$/, '');
    if (trimmed) allowed.add(trimmed);
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, '');
  if (appUrl) allowed.add(appUrl);

  return allowed;
}

/**
 * Enforces same-origin or explicitly allowlisted Origin on mutating requests (POST, PATCH, DELETE).
 */
export function requireAllowedOrigin(request: Request): void {
  const method = request.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return;
  }

  const origin = request.headers.get('origin')?.trim().replace(/\/+$/, '');
  const host =
    request.headers.get('x-forwarded-host')?.trim() ||
    request.headers.get('host')?.trim();

  if (!origin) {
    // Reject cross-site or non-browser mutating requests lacking an Origin header unless Referer matches host
    const referer = request.headers.get('referer')?.trim();
    if (referer && host) {
      try {
        const refUrl = new URL(referer);
        if (refUrl.host === host) return;
      } catch {
        // fall through to error
      }
    }
    throw new ApiError(403, 'ORIGIN_REQUIRED', 'Request origin could not be verified.');
  }

  let originHost = '';
  try {
    originHost = new URL(origin).host;
  } catch {
    throw new ApiError(403, 'INVALID_ORIGIN', 'Invalid request origin.');
  }

  // Same-origin check against request Host / X-Forwarded-Host
  if (host && originHost === host) {
    return;
  }

  const allowed = parseAllowedOrigins();
  if (allowed.has(origin)) {
    return;
  }

  throw new ApiError(403, 'FORBIDDEN_ORIGIN', 'Request origin is not permitted.');
}
