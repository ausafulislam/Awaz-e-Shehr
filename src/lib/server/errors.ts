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
}) {
  const uidHash = params.uid ? hashUidForLog(params.uid) : 'anonymous';
  const payload = JSON.stringify({
    event: params.event,
    uidHash,
    status: params.status,
    ...(params.code ? { code: params.code } : {}),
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

  // Never leak raw Error stack traces, keys, or upstream tokens
  logServerEvent({ event: eventName, uid, status: 500, code: 'INTERNAL_ERROR' });
  return NextResponse.json(
    { error: 'An unexpected error occurred. Please try again.', code: 'INTERNAL_ERROR' },
    { status: 500 }
  );
}
