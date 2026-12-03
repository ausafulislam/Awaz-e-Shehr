import { ApiError } from './errors';
import { isFirebaseAdminConfigured } from './env';
import { getAdminAuth } from './firebaseAdmin';

export interface VerifiedUser {
  uid: string;
  email: string | null;
  name: string | null;
}

/**
 * Verifies the Firebase ID token in "Authorization: Bearer <token>" using firebase-admin.
 * Rejects with 401 when missing/invalid, or 503 NOT_CONFIGURED when Firebase Admin is not configured.
 */
export async function requireAuth(request: Request): Promise<VerifiedUser> {
  if (!isFirebaseAdminConfigured()) {
    throw new ApiError(
      503,
      'NOT_CONFIGURED',
      'Firebase server authentication is not configured yet.'
    );
  }

  const authHeader = request.headers.get('authorization') || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match || !match[1]) {
    throw new ApiError(401, 'UNAUTHORIZED', 'Authentication token is required.');
  }

  const adminAuth = getAdminAuth();
  if (!adminAuth) {
    throw new ApiError(503, 'NOT_CONFIGURED', 'Firebase server authentication is unavailable.');
  }

  try {
    const decoded = await adminAuth.verifyIdToken(match[1].trim(), true);
    return {
      uid: decoded.uid,
      email: typeof decoded.email === 'string' ? decoded.email : null,
      name: typeof decoded.name === 'string' ? decoded.name : null,
    };
  } catch {
    throw new ApiError(401, 'INVALID_TOKEN', 'Session expired or invalid. Please sign in again.');
  }
}
