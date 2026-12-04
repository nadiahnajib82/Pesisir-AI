// The caller's IP, for per-IP limits only (T-20). Server only.
//
// The raw address is never logged or stored. Per-IP counters use a salted SHA-256 hash, and the
// salt (AI_USAGE_SALT) stays on the server, so a stored hash cannot be reversed by trying every
// IPv4 address.

import 'server-only';

import { createHash } from 'node:crypto';

/**
 * The client IP as Vercel passes it: the first address in `x-forwarded-for` (Vercel overwrites
 * this header at its edge, so callers cannot spoof it there), else `x-real-ip`. Null when absent,
 * for example in local development.
 */
export function clientIp(headers: Headers): string | null {
  const forwarded = headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  if (forwarded) return forwarded;
  return headers.get('x-real-ip')?.trim() || null;
}

/**
 * The per-IP counter scope: `ip:` + SHA-256(salt, ip). Callers without a known IP share one
 * bucket, so a missing header never means "unlimited".
 */
export function hashClientIp(ip: string | null, salt: string): string {
  const digest = createHash('sha256').update(salt).update('\u0000').update(ip ?? 'unknown').digest('hex');
  return `ip:${digest}`;
}
