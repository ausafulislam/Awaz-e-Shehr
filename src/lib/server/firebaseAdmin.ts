import crypto from 'node:crypto';
import { cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import { getFirestore, initializeFirestore, type Firestore } from 'firebase-admin/firestore';
import { isFirebaseAdminConfigured } from './env';
import { ApiError } from './errors';

let cachedApp: App | null = null;
let cachedDb: Firestore | null = null;

function stripSurroundingQuotes(raw: string): string {
  const trimmed = raw.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

/**
 * Normalizes FIREBASE_PRIVATE_KEY pasted into hosting dashboards (Vercel, etc.).
 * Handles surrounding quotes, escaped newlines (\n), CRLF, and base64-encoded PEMs.
 */
function normalizePrivateKey(raw: string): string {
  let key = stripSurroundingQuotes(raw);
  key = key.replace(/\\r\\n/g, '\n').replace(/\\n/g, '\n').replace(/\r\n/g, '\n').trim();

  if (!key.includes('BEGIN') && key.length > 64) {
    try {
      const decoded = Buffer.from(key, 'base64').toString('utf8').trim();
      if (decoded.includes('BEGIN') && decoded.includes('PRIVATE KEY')) {
        key = decoded.replace(/\\n/g, '\n').replace(/\r\n/g, '\n').trim();
      }
    } catch {
      // keep original
    }
  }

  return key;
}

/**
 * Validates FIREBASE_PRIVATE_KEY format using node:crypto without exposing any key content.
 */
export function validatePrivateKeyPem(): { valid: boolean; reason: string } {
  const raw = process.env.FIREBASE_PRIVATE_KEY?.trim();
  if (!raw) {
    return { valid: false, reason: 'missing' };
  }
  const normalized = normalizePrivateKey(raw);
  if (!normalized.includes('-----BEGIN') || !normalized.includes('-----END')) {
    return { valid: false, reason: 'missing_pem_headers' };
  }
  try {
    crypto.createPrivateKey(normalized);
    return { valid: true, reason: 'valid' };
  } catch {
    return { valid: false, reason: 'invalid_pem_format' };
  }
}

function initAdminApp(): App | null {
  if (!isFirebaseAdminConfigured()) {
    return null;
  }
  if (cachedApp) {
    return cachedApp;
  }
  const existing = getApps();
  if (existing.length > 0) {
    cachedApp = existing[0];
    return cachedApp;
  }

  const projectId = stripSurroundingQuotes(process.env.FIREBASE_PROJECT_ID!);
  const clientEmail = stripSurroundingQuotes(process.env.FIREBASE_CLIENT_EMAIL!);
  const privateKey = normalizePrivateKey(process.env.FIREBASE_PRIVATE_KEY!);

  try {
    cachedApp = initializeApp({
      credential: cert({
        projectId,
        clientEmail,
        privateKey,
      }),
      projectId,
    });
  } catch {
    throw new ApiError(
      503,
      'NOT_CONFIGURED',
      'Firebase server credentials (FIREBASE_PRIVATE_KEY / FIREBASE_CLIENT_EMAIL) are malformed or invalid.',
      ['FIREBASE_PRIVATE_KEY', 'FIREBASE_CLIENT_EMAIL']
    );
  }

  return cachedApp;
}

export function getAdminAuth(): Auth | null {
  const app = initAdminApp();
  return app ? getAuth(app) : null;
}

export function getAdminDb(): Firestore | null {
  if (cachedDb) return cachedDb;
  const app = initAdminApp();
  if (!app) return null;

  try {
    // preferRest avoids @grpc/grpc-js & .proto path issues in serverless / Next.js bundles
    cachedDb = initializeFirestore(app, {
      preferRest: true,
    });
  } catch {
    // Fallback if Firestore was already initialized on this FirebaseApp instance (e.g., dev HMR)
    cachedDb = getFirestore(app);
  }

  return cachedDb;
}
