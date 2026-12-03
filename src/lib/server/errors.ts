import { NextResponse } from 'next/server';
import { hashUidForLog } from './mask';

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    public publicMessage: string
  ) {
    super(publicMessage);
  }
}

export function logServerEvent(params: {
  event: string;
  uid?: string | null;
  status: number;
  code?: string;
}) {
  const uidHash = params.uid ? hashUidForLog(params.uid) : 'anonymous';
  console.info(
    JSON.stringify({
      event: params.event,
      uidHash,
      status: params.status,
      ...(params.code ? { code: params.code } : {}),
      ts: new Date().toISOString(),
    })
  );
}

export function handleApiError(err: unknown, eventName: string, uid?: string | null): NextResponse {
  if (err instanceof ApiError) {
    logServerEvent({ event: eventName, uid, status: err.status, code: err.code });
    return NextResponse.json(
      { error: err.publicMessage, code: err.code },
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
