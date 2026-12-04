'use client';

import { getFreshIdToken } from '@/lib/firebaseClient';

export class ApiClientError extends Error {
  constructor(
    public status: number,
    public code: string,
    public message: string
  ) {
    super(message);
  }
}

async function parseJsonSafe(res: Response): Promise<Record<string, unknown>> {
  try {
    return (await res.json()) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & {
    requireAuth?: boolean;
    extraHeaders?: Record<string, string>;
  } = {}
): Promise<T> {
  const { requireAuth = true, extraHeaders, headers, ...rest } = options;

  const mergedHeaders = new Headers(headers);
  if (!mergedHeaders.has('Content-Type') && rest.body) {
    mergedHeaders.set('Content-Type', 'application/json');
  }

  if (extraHeaders) {
    for (const [k, v] of Object.entries(extraHeaders)) {
      mergedHeaders.set(k, v);
    }
  }

  if (requireAuth) {
    const token = await getFreshIdToken(false);
    if (!token) {
      throw new ApiClientError(401, 'UNAUTHORIZED', 'Please sign in to continue.');
    }
    mergedHeaders.set('Authorization', `Bearer ${token}`);
  }

  let res = await fetch(path, {
    ...rest,
    headers: mergedHeaders,
    credentials: 'same-origin',
  });

  let data = await parseJsonSafe(res);

  // If Firebase ID token expired (not Gmail OAuth 401), refresh once and retry
  if (res.status === 401 && requireAuth && data.code !== 'GMAIL_REAUTH_REQUIRED') {
    const refreshedToken = await getFreshIdToken(true);
    if (refreshedToken) {
      mergedHeaders.set('Authorization', `Bearer ${refreshedToken}`);
      res = await fetch(path, {
        ...rest,
        headers: mergedHeaders,
        credentials: 'same-origin',
      });
      data = await parseJsonSafe(res);
    }
  }

  if (!res.ok) {
    const code = typeof data.code === 'string' ? data.code : `HTTP_${res.status}`;
    const msg =
      typeof data.error === 'string'
        ? data.error
        : 'Request failed. Please try again.';
    throw new ApiClientError(res.status, code, msg);
  }

  return data as T;
}
