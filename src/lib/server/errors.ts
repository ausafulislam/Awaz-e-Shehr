import { NextResponse } from 'next/server';
import { hashUidForLog } from './mask';

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    public publicMessage: string,
    public missingVars?: string[]
  ) {
    super(publicMessage);
  }
}

export function logServerEvent(params: {
  event: string;
  uid?: string | null;
  status: number;
  code?: string;
  missingVars?: string[];
  errorCategory?: string;
}) {
  const uidHash = params.uid ? hashUidForLog(params.uid) : 'anonymous';
  const payload = JSON.stringify({
    event: params.event,
    uidHash,
    status: params.status,
    ...(params.code ? { code: params.code } : {}),
    ...(params.errorCategory ? { errorCategory: params.errorCategory } : {}),
    ...(params.missingVars && params.missingVars.length > 0
      ? { missingVars: params.missingVars }
      : {}),
    ts: new Date().toISOString(),
  });
  if (params.status >= 500) {
    console.error(payload);
  } else {
    console.info(payload);
  }
}

function classifySafeBackendError(err: unknown): {
  status: number;
  code: string;
  message: string;
  category: string;
} | null {
  if (!(err instanceof Error)) return null;
  const codeProp = 'code' in err ? (err as { code?: unknown }).code : undefined;
  const rawCode =
    typeof codeProp === 'string' || typeof codeProp === 'number' ? String(codeProp) : '';
  const msg = err.message || '';

  if (
    /DECODER|PEM|private key|secretOrPrivateKey|Invalid credential|invalid_grant|app\/invalid-credential/i.test(
      `${rawCode} ${msg}`
    )
  ) {
    return {
      status: 503,
      code: 'NOT_CONFIGURED',
      message:
        'Firebase server credentials (FIREBASE_PRIVATE_KEY / FIREBASE_CLIENT_EMAIL) are invalid or malformed.',
      category: `admin_credential:${rawCode || err.name}`,
    };
  }

  if (
    rawCode === '5' ||
    rawCode === 'NOT_FOUND' ||
    /database \(default\) does not exist|NOT_FOUND.*database/i.test(msg)
  ) {
    return {
      status: 503,
      code: 'NOT_CONFIGURED',
      message:
        'Firestore database is not initialized in this Firebase project. Create the (default) Firestore database in Firebase Console.',
      category: `firestore_not_found:${rawCode || err.name}`,
    };
  }

  if (
    rawCode === '7' ||
    rawCode === 'PERMISSION_DENIED' ||
    /Cloud Firestore API has not been used|PERMISSION_DENIED/i.test(msg)
  ) {
    return {
      status: 503,
      code: 'NOT_CONFIGURED',
      message:
        'Firestore API is disabled or the Firebase service account lacks Firestore permissions.',
      category: `firestore_permission:${rawCode || err.name}`,
    };
  }

  if (rawCode === '9' || rawCode === 'FAILED_PRECONDITION' || /requires an index/i.test(msg)) {
    return {
      status: 500,
      code: 'FIRESTORE_INDEX_REQUIRED',
      message: 'Database query requires a Firestore index. Please try again shortly.',
      category: `firestore_index:${rawCode || err.name}`,
    };
  }

  if (rawCode === '16' || rawCode === 'UNAUTHENTICATED') {
    return {
      status: 503,
      code: 'NOT_CONFIGURED',
      message:
        'Firebase Admin service account authentication failed. Verify FIREBASE_CLIENT_EMAIL and FIREBASE_PRIVATE_KEY.',
      category: `firestore_unauthenticated:${rawCode || err.name}`,
    };
  }

  return {
    status: 500,
    code: 'INTERNAL_ERROR',
    message: 'An unexpected error occurred. Please try again.',
    category: `${err.name}${rawCode ? `:${rawCode}` : ''}`,
  };
}

export function handleApiError(err: unknown, eventName: string, uid?: string | null): NextResponse {
  if (err instanceof ApiError) {
    logServerEvent({
      event: eventName,
      uid,
      status: err.status,
      code: err.code,
      missingVars: err.missingVars,
    });
    return NextResponse.json(
      {
        error: err.publicMessage,
        code: err.code,
        ...(err.missingVars && err.missingVars.length > 0 ? { missing: err.missingVars } : {}),
      },
      { status: err.status }
    );
  }

  // Classify safe infrastructure/Firestore error categories without leaking keys, stacks, or tokens
  const classified = classifySafeBackendError(err);
  const status = classified?.status ?? 500;
  const code = classified?.code ?? 'INTERNAL_ERROR';
  const message = classified?.message ?? 'An unexpected error occurred. Please try again.';

  logServerEvent({
    event: eventName,
    uid,
    status,
    code,
    errorCategory: classified?.category ?? 'unknown',
  });
  return NextResponse.json({ error: message, code }, { status });
}
