import { ApiError } from './errors';

export interface VerifiedUser {
  uid: string;
  email: string | null;
  name: string | null;
}

interface IdentityToolkitUser {
  localId?: unknown;
  email?: unknown;
  displayName?: unknown;
  disabled?: unknown;
}

interface IdentityToolkitLookupResponse {
  users?: IdentityToolkitUser[];
}

const AUTH_LOOKUP_TIMEOUT_MS = 5000;

/**
 * Verifies the Firebase ID token in "Authorization: Bearer <token>" via Firebase Identity Toolkit REST API.
 * Uses pure fetch (zero firebase-admin/auth / jose ESM issues in serverless runtimes).
 * Rejects with 401 when missing/invalid, or 503 on timeout or missing API key.
 */
export async function requireAuth(request: Request): Promise<VerifiedUser> {
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim() || '';
  if (!apiKey) {
    throw new ApiError(
      503,
      'NOT_CONFIGURED',
      'Firebase authentication is not configured. Missing: NEXT_PUBLIC_FIREBASE_API_KEY',
      ['NEXT_PUBLIC_FIREBASE_API_KEY']
    );
  }

  const authHeader = request.headers.get('authorization') || '';
  const match = authHeader.match(/^Bearer\s+([^\s]+)$/i);
  const idToken = match?.[1]?.trim() || '';
  if (!idToken) {
    throw new ApiError(401, 'UNAUTHORIZED', 'Authentication token is required.');
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), AUTH_LOOKUP_TIMEOUT_MS);

  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ idToken }),
        cache: 'no-store',
        signal: controller.signal,
      }
    );

    if (!res.ok) {
      throw new ApiError(401, 'INVALID_TOKEN', 'Session expired or invalid. Please sign in again.');
    }

    const data = (await res.json()) as IdentityToolkitLookupResponse;
    const user = Array.isArray(data.users) && data.users.length > 0 ? data.users[0] : null;
    if (!user || typeof user.localId !== 'string' || !user.localId || user.disabled === true) {
      throw new ApiError(401, 'INVALID_TOKEN', 'Session expired or invalid. Please sign in again.');
    }

    return {
      uid: user.localId,
      email: typeof user.email === 'string' ? user.email : null,
      name: typeof user.displayName === 'string' ? user.displayName : null,
    };
  } catch (err) {
    if (err instanceof ApiError) {
      throw err;
    }
    throw new ApiError(
      503,
      'SERVICE_UNAVAILABLE',
      'Authentication verification timed out or is temporarily unavailable. Please try again.'
    );
  } finally {
    clearTimeout(timeoutId);
  }
}
