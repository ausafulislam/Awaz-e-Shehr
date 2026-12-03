import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/server/auth';
import { getServerEnvPresenceStatus, isMocksForced } from '@/lib/server/env';
import { handleApiError, logServerEvent } from '@/lib/server/errors';
import { enforceUserAndIpRateLimit } from '@/lib/server/rateLimit';

export async function GET(request: Request) {
  let uid: string | null = null;
  try {
    const user = await requireAuth(request);
    uid = user.uid;

    enforceUserAndIpRateLimit({
      request,
      uid,
      scope: 'diagnostics_read',
      userLimit: 30,
      ipLimit: 60,
      windowMs: 60_000,
    });

    logServerEvent({ event: 'diagnostics_read', uid, status: 200 });

    return NextResponse.json(
      {
        serviceMode: isMocksForced() ? 'mock' : 'real',
        serverVars: getServerEnvPresenceStatus(),
      },
      {
        status: 200,
        headers: {
          'Cache-Control': 'no-store',
        },
      }
    );
  } catch (err) {
    return handleApiError(err, 'diagnostics_read', uid);
  }
}
