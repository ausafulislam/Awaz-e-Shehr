import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/server/auth';
import { getServerDirectoryLabels } from '@/lib/server/directory';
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
      scope: 'directory',
      userLimit: 60,
      ipLimit: 120,
      windowMs: 60_000,
    });

    const channels = getServerDirectoryLabels();
    logServerEvent({ event: 'directory_read', uid, status: 200 });
    return NextResponse.json({ channels }, { status: 200 });
  } catch (err) {
    return handleApiError(err, 'directory_read', uid);
  }
}
