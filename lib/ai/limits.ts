// AI spend limits (T-20), read from server environment variables so the owner can lower or raise
// them in Vercel without a code change. Pure: the caller passes the environment in.
//
// Worst-case AI spend in one day is bounded by
//   dailyCap × (prompt tokens + maxOutputTokens) × the provider's price per token,
// because every call takes a slot before the provider is called (lib/geo/queries/ai-usage.ts)
// and each call asks for at most `maxOutputTokens`. docs/api-protection.md has the numbers.
//
// Anything missing or malformed fails closed: an unreadable cap turns AI off rather than
// removing the limit, and the interface shows the template text instead (ARCHITECTURE.md §10).

export interface AiLimits {
  /** False without a provider key, an IP salt, or a cap of at least 1: every request gets the fallback text. */
  enabled: boolean;
  /** Most AI calls the whole site may make per day (Malaysia time). */
  dailyCap: number;
  /** Most AI calls one IP may make per day. */
  perIpDailyLimit: number;
  /** Provider call deadline; past it the fallback text is used. */
  timeoutMs: number;
  /** Largest answer the provider may return per call. */
  maxOutputTokens: number;
  /** Server-only salt for hashing caller IPs. Required: without it, stored IP hashes could be reversed. */
  ipSalt: string;
}

/** Shortest accepted `AI_USAGE_SALT`. */
export const MIN_SALT_CHARS = 16;

export const AI_LIMIT_DEFAULTS = {
  dailyCap: 200,
  perIpDailyLimit: 20,
  timeoutMs: 8_000,
  maxOutputTokens: 600,
} as const;

/** Hard ceilings: a typo in Vercel cannot lift a limit past these. */
export const AI_LIMIT_CEILINGS = {
  dailyCap: 5_000,
  perIpDailyLimit: 200,
  timeoutMs: 15_000,
  maxOutputTokens: 2_000,
} as const;

/** The environment (or a test object). Read: AI_PROVIDER_API_KEY, AI_DAILY_CAP, AI_PER_IP_DAILY_LIMIT,
 * AI_TIMEOUT_MS, AI_MAX_OUTPUT_TOKENS, AI_USAGE_SALT. Indexed so `process.env` fits. */
export type AiEnv = Readonly<Record<string, string | undefined>>;

/** A whole number from 0 to `max`; unset → `fallback`; malformed or out of range → null. */
function wholeNumber(raw: string | undefined, fallback: number, max: number): number | null {
  if (raw === undefined || raw.trim() === '') return fallback;
  if (!/^\d+$/.test(raw.trim())) return null;
  const n = Number(raw.trim());
  return n <= max ? n : null;
}

export function readAiLimits(env: AiEnv): AiLimits {
  const dailyCap = wholeNumber(env.AI_DAILY_CAP, AI_LIMIT_DEFAULTS.dailyCap, AI_LIMIT_CEILINGS.dailyCap);
  const perIp = wholeNumber(env.AI_PER_IP_DAILY_LIMIT, AI_LIMIT_DEFAULTS.perIpDailyLimit, AI_LIMIT_CEILINGS.perIpDailyLimit);
  const timeout = wholeNumber(env.AI_TIMEOUT_MS, AI_LIMIT_DEFAULTS.timeoutMs, AI_LIMIT_CEILINGS.timeoutMs);
  const tokens = wholeNumber(env.AI_MAX_OUTPUT_TOKENS, AI_LIMIT_DEFAULTS.maxOutputTokens, AI_LIMIT_CEILINGS.maxOutputTokens);

  const hasKey = !!env.AI_PROVIDER_API_KEY?.trim();
  const limits: AiLimits = {
    dailyCap: dailyCap ?? 0,
    perIpDailyLimit: perIp ?? 0,
    // A broken timeout or token setting falls back to the default, which is itself a limit.
    timeoutMs: timeout && timeout > 0 ? timeout : AI_LIMIT_DEFAULTS.timeoutMs,
    maxOutputTokens: tokens && tokens > 0 ? tokens : AI_LIMIT_DEFAULTS.maxOutputTokens,
    ipSalt: env.AI_USAGE_SALT?.trim() ?? '',
    enabled: false,
  };
  // No salt → unsalted IPv4 hashes could be reversed by trying every address, so AI stays off.
  limits.enabled = hasKey && limits.ipSalt.length >= MIN_SALT_CHARS && limits.dailyCap >= 1 && limits.perIpDailyLimit >= 1;
  return limits;
}
