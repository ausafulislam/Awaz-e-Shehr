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

function readStringProp(obj: unknown, key: string): string {
  if (typeof obj !== 'object' || obj === null || !(key in obj)) return '';
  const val = (obj as Record<string, unknown>)[key];
  if (typeof val === 'string' || typeof val === 'number') return String(val);
  return '';
}

export function classifySafeBackendError(err: unknown): {
  status: number;
  code: string;
  message: string;
  category: string;
} {
  const errName = err instanceof Error ? err.name : typeof err;
  const rawCode = readStringProp(err, 'code');
  const httpStatus = readStringProp(err, 'status') || readStringProp(err, 'statusCode');
  const reason = readStringProp(err, 'reason');
  const msg = err instanceof Error ? err.message : readStringProp(err, 'message');
  const combined = `${rawCode} ${httpStatus} ${reason} ${msg}`;

  if (
    /DECODER|ERR_OSSL|PEM|private key|secretOrPrivateKey|Invalid credential|invalid_grant|app\/invalid-credential/i.test(
      combined
    )
  ) {
    return {
      status: 503,
      code: 'NOT_CONFIGURED',
      message:
        'Firebase server credentials (FIREBASE_PRIVATE_KEY / FIREBASE_CLIENT_EMAIL) are invalid or malformed.',
      category: `admin_credential:${rawCode || errName}`,
    };
  }

  if (
    rawCode === '5' ||
    rawCode === '404' ||
    httpStatus === '404' ||
    rawCode === 'NOT_FOUND' ||
    /database \(default\) does not exist|NOT_FOUND.*database|projects\/.*\/databases/i.test(msg)
  ) {
    return {
      status: 503,
      code: 'NOT_CONFIGURED',
      message:
        'Firestore database is not initialized in this Firebase project. Create the (default) Firestore database in Firebase Console.',
      category: `firestore_not_found:${rawCode || httpStatus || errName}`,
    };
  }

  if (
    rawCode === '7' ||
    rawCode === '403' ||
    httpStatus === '403' ||
    rawCode === 'PERMISSION_DENIED' ||
    reason === 'SERVICE_DISABLED' ||
    /Cloud Firestore API has not been used|PERMISSION_DENIED|SERVICE_DISABLED/i.test(combined)
  ) {
    return {
      status: 503,
      code: 'NOT_CONFIGURED',
      message:
        'Cloud Firestore API is disabled or the Firebase service account lacks Firestore permissions.',
      category: `firestore_permission:${rawCode || reason || httpStatus || errName}`,
    };
  }

  if (/Datastore Mode/i.test(msg)) {
    return {
      status: 503,
      code: 'NOT_CONFIGURED',
      message:
        'Project database is in Datastore Mode instead of Firestore Native Mode.',
      category: `firestore_datastore_mode:${rawCode || errName}`,
    };
  }

  if (rawCode === '9' || rawCode === 'FAILED_PRECONDITION' || /requires an index/i.test(msg)) {
    return {
      status: 503,
      code: 'FIRESTORE_INDEX_REQUIRED',
      message: 'Database query precondition failed (check Firestore mode and indexes).',
      category: `firestore_precondition:${rawCode || errName}`,
    };
  }

  if (
    rawCode === '16' ||
    rawCode === '401' ||
    httpStatus === '401' ||
    rawCode === 'UNAUTHENTICATED' ||
    /invalid authentication credentials|UNAUTHENTICATED/i.test(combined)
  ) {
    return {
      status: 503,
      code: 'NOT_CONFIGURED',
      message:
        'Firebase Admin service account authentication failed. Verify FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, and FIREBASE_PRIVATE_KEY.',
      category: `firestore_unauthenticated:${rawCode || httpStatus || errName}`,
    };
  }

  if (
    rawCode === '14' ||
    rawCode === '4' ||
    rawCode === 'UNAVAILABLE' ||
    rawCode === 'DEADLINE_EXCEEDED' ||
    /ENOTFOUND|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN|fetch failed/i.test(combined)
  ) {
    return {
      status: 503,
      code: 'SERVICE_UNAVAILABLE',
      message: 'Unable to reach Firebase/Firestore services right now. Please try again.',
      category: `network_unavailable:${rawCode || errName}`,
    };
  }

  const safeCategory = `${errName}${rawCode ? `:${rawCode}` : httpStatus ? `:${httpStatus}` : ''}`;
  return {
    status: 500,
    code: 'INTERNAL_ERROR',
    message: `An unexpected server error occurred (${safeCategory}). Check /diagnostics for server status.`,
    category: safeCategory,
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

  logServerEvent({
    event: eventName,
    uid,
    status: classified.status,
    code: classified.code,
    errorCategory: classified.category,
  });

  return NextResponse.json(
    {
      error: classified.message,
      code: classified.code,
      ...(classified.status >= 500 ? { diagnostic: classified.category } : {}),
    },
    { status: classified.status }
  );
}
