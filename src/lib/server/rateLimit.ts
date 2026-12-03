import { ApiError } from './errors';

interface BucketEntry {
  timestamps: number[];
}

// Note: In-memory sliding window limiter. Serverless instances do not share memory across workers;
// for multi-region production traffic, back this with Redis or Upstash.
const buckets = new Map<string, BucketEntry>();

export function getClientIp(request: Request): string {
  const xff = request.headers.get('x-forwarded-for');
  if (xff) {
    return xff.split(',')[0].trim();
  }
  return request.headers.get('x-real-ip')?.trim() || 'unknown';
}

export function enforceRateLimit(params: {
  key: string;
  limit: number;
  windowMs: number;
}): void {
  const now = Date.now();
  const cutoff = now - params.windowMs;
  const entry = buckets.get(params.key) ?? { timestamps: [] };
  entry.timestamps = entry.timestamps.filter((t) => t > cutoff);

  if (entry.timestamps.length >= params.limit) {
    throw new ApiError(
      429,
      'RATE_LIMITED',
      'Too many requests. Please wait a moment and try again.'
    );
  }

  entry.timestamps.push(now);
  buckets.set(params.key, entry);

  // Periodic cleanup to keep memory bounded
  if (buckets.size > 2000) {
    for (const [k, v] of buckets.entries()) {
      const active = v.timestamps.filter((t) => t > cutoff);
      if (active.length === 0) buckets.delete(k);
      else v.timestamps = active;
    }
  }
}

export function enforceUserAndIpRateLimit(params: {
  request: Request;
  uid: string;
  scope: string;
  userLimit: number;
  ipLimit: number;
  windowMs: number;
}): void {
  const ip = getClientIp(params.request);
  enforceRateLimit({
    key: `${params.scope}:uid:${params.uid}`,
    limit: params.userLimit,
    windowMs: params.windowMs,
  });
  enforceRateLimit({
    key: `${params.scope}:ip:${ip}`,
    limit: params.ipLimit,
    windowMs: params.windowMs,
  });
}
