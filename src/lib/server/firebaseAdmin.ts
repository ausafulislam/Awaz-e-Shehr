import { cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import { getFirestore, initializeFirestore, type Firestore } from 'firebase-admin/firestore';
import { isFirebaseAdminConfigured } from './env';
import { ApiError } from './errors';

let cachedApp: App | null = null;
let cachedDb: Firestore | null = null;

/**
 * Normalizes FIREBASE_PRIVATE_KEY pasted into hosting dashboards (Vercel, etc.).
 * Handles surrounding quotes, escaped newlines (\n), and CRLF line endings.
 */
function normalizePrivateKey(raw: string): string {
  let key = raw.trim();
  if (
    (key.startsWith('"') && key.endsWith('"')) ||
    (key.startsWith("'") && key.endsWith("'"))
  ) {
    key = key.slice(1, -1);
  }
  key = key.replace(/\\r\\n/g, '\n').replace(/\\n/g, '\n').replace(/\r\n/g, '\n').trim();
  return key;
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

  const projectId = process.env.FIREBASE_PROJECT_ID!.trim();
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL!.trim();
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
