# Public API protection, limits and monitoring (T-20)

The site is public with no login. Every `/api/*` route reaches the database, and `/api/explain`
(T-16) will reach a paid AI provider. This page lists every protection, where it lives and how to
change it.

| Layer | What | Where |
|---|---|---|
| Edge | Rate limit per IP on `/api/*` | Vercel Firewall rule (below) |
| Route | Strict input validation: unknown fields and query parameters refused | `lib/api/query.ts`, each route |
| Route | Size limits | see [Size limits](#size-limits) |
| AI | Per-IP daily limit, site-wide daily cap, timeout, fallback text | `lib/ai/limits.ts`, `lib/api/ai-guard.ts`, `ai_usage` table |
| Database | Query deadline; pooled, stateless connection | `lib/geo/queries/timeout.ts`, `lib/geo/queries/db.ts` |
| Monitoring | One structured log line per failed request, no personal data | `lib/api/log.ts` |
| Browser | Security headers and CSP | `lib/security/headers.ts`, `next.config.ts` |

## Rate limiting (Vercel Firewall)

ADR-10 chose Vercel Firewall rate-limit rules over an in-app limiter. A rule stops excess requests
at Vercel's edge, **before a function runs or the database wakes up**, so abuse costs neither
compute nor Neon hours, and the AI provider is never reached.

**Plan allowance (checked in T-20, Vercel docs, August 2026):** the Hobby plan allows **one**
rate-limit rule per project (fixed window, 10 s to 10 min, keyed by IP or JA4) with 1,000,000
allowed requests included; Pro allows 40 rules. One rule covers everything, so the setup below
works on either plan. If a route ever needs its own tighter limit and the plan has no spare rule,
the fallback is the in-app limits that already exist for it (for `/api/explain`: the per-IP
daily limit in the `ai_usage` table).

### The rule

Vercel dashboard → project `pesisir-ai` → **Firewall** → **Configure** → **+ New Rule**:

| Field | Value |
|---|---|
| Name | `API rate limit per IP` |
| If | **Request Path** · **Starts with** · `/api/` |
| And | **Request Path** · **Does not equal** · `/api/cron/cleanup-assessments` (Vercel's own cron, T-14) |
| Then | **Rate Limit** · **Fixed Window** |
| Time window | `60` s |
| Request limit | `60` |
| Key | **IP Address** |
| Action when exceeded | **Too Many Requests (429)** |

Then **Review Changes → Publish**. Rules apply to production and preview deployments of the
project. To try it safely first, set the action to **Log**, watch the Firewall overview for a day,
then switch to 429.

**Why 60 per minute:** typing in the search box makes at most one call per debounce (about 3 a
second while typing fast), opening the map makes 2–4 calls, and an assessment is one call. A
person using the site never comes near 60 a minute; a script hammering the database does.
Search and layer responses are also served from Vercel's CDN for an hour, and cached responses
never reach the function.

**What the user sees:** Vercel answers 429 with its own body, which cannot carry a message key.
The interface recognises the status (`lib/api/client.ts`) and shows `api.rate_limited` in the
reader's language. No database query or AI call has run.

## Input validation

Every route declares the query parameters it accepts as a Zod strict object
(`lib/api/query.ts`). An unknown parameter, the same parameter twice, a value over 256
characters or a query string over 1,024 characters is refused with 400 and
`api.query.invalid`, before the database is touched. Vercel's own preview parameters
(exactly `_vercel_share`, `_vercel_jwt`, `x-vercel-protection-bypass`,
`x-vercel-set-bypass-cookie`) are ignored, so share links and bypass tokens keep working. Refusing unknown parameters also stops
callers getting past the CDN cache with random `?x=…` values.

`/api/upload` also refuses any form field other than `file`, and `/api/assess` and
`/api/assessments` validate their JSON bodies with a strict Zod schema
(`lib/assessment/input.ts`): an unknown field anywhere, such as a forged `result`, is refused with
`api.request.unknown_fields`. `GET /api/assess` accepts only the share parameter `a`.

## Size limits

| Input | Limit | Where |
|---|---|---|
| Upload request body | 4.5 MB (read in chunks, refused as soon as it passes) | `lib/geo/upload/limits.ts` |
| Uploaded file | 4 MB; unzipped shapefile 16 MB | `lib/geo/upload/limits.ts` |
| Polygon vertices (upload and assessment) | 5,000 | `lib/geo/upload/limits.ts` |
| Search query | 2 to 64 characters, 8 results | `lib/geo/search.ts` |
| Any query parameter / query string | 256 / 1,024 characters | `lib/api/query.ts` |
| Assessment JSON body | 512 KB | `lib/assessment/input.ts` |
| Notes | 2,000 characters, never stored or logged | `lib/assessment/input.ts` |

## AI spend protection

`/api/explain` (T-16) wraps its provider call in `runWithAiBudget` (`lib/api/ai-guard.ts`):

1. **AI off** (no `AI_PROVIDER_API_KEY`, no `AI_USAGE_SALT` of at least 16 characters, or a cap of 0): the provider is not called.
2. **Reserve a slot** in the `ai_usage` table, in one SQL statement: one from the caller's daily
   allowance, then one from the site-wide daily cap. Postgres locks each counter row while it is
   updated, so concurrent requests queue and **the daily cap cannot be passed**
   (`tests/db/ai-usage.test.ts` fires 40 requests at once against a cap of 7 and gets exactly 7).
   If the counters cannot be read, the call is refused (fail closed).
3. **Call with a deadline**; past it, or on any provider error, the fallback is used.

Whenever AI is not used, the route shows the template text (ARCHITECTURE.md §10) with the
notice `ai.notice.limit_reached` or `ai.notice.unavailable`. The page is always complete.

The "day" is Malaysia time. The caller is stored only as `ip:` + SHA-256(salt, IP); rows older
than yesterday are deleted as new ones are written.

**Worst-case daily spend** = `AI_DAILY_CAP` × (prompt tokens + `AI_MAX_OUTPUT_TOKENS`) × the
provider's price per token. T-16 records the prompt size and the provider's price next to this
line once the provider is chosen. With the defaults (200 calls, 600 output tokens) and a prompt of
about 2,000 tokens, that is at most about 520,000 tokens a day.

| Variable (server only) | Default | Ceiling | Meaning |
|---|---|---|---|
| `AI_PROVIDER_API_KEY` | unset (AI off) | — | Provider key (T-16) |
| `AI_DAILY_CAP` | 200 | 5,000 | AI calls per day, whole site |
| `AI_PER_IP_DAILY_LIMIT` | 20 | 200 | AI calls per day, per caller |
| `AI_TIMEOUT_MS` | 8,000 | 15,000 | Provider call deadline |
| `AI_MAX_OUTPUT_TOKENS` | 600 | 2,000 | Largest answer per call |
| `AI_USAGE_SALT` | unset (AI off) | — | Secret salt for IP hashes, at least 16 characters; **required** for AI to run |

A missing, malformed or over-ceiling cap **turns AI off** rather than lifting the limit. Change a
value in Vercel → Settings → Environment Variables, then redeploy.

## Database protection

- **Query deadline:** every query from the app's connection is abandoned after 8 s
  (`QUERY_TIMEOUT_MS`) with a `TimeoutError`; the route answers 503 with a message key. Imports,
  migrations and seeding use their own direct connection and are not limited.
- **Connections:** the app uses Neon's HTTP driver on the pooled `DATABASE_URL`. Each query is
  one stateless HTTPS request, so serverless functions hold no open connections and cannot
  exhaust the database's connection limit, however many start at once.
- **Cost:** the edge rate limit and the CDN cache keep most requests from reaching Neon at all,
  so the compute can scale to zero between visits.

## Monitoring

Every API route handler is wrapped in `withRoute` (`lib/api/log.ts`). For each failed request
(status ≥ 500, or an unexpected throw, which becomes a 500 with `api.unexpected_error`) it writes
one JSON line at error level:

```json
{"event":"api_error","route":"/api/search","method":"GET","status":503,"ms":8012}
{"event":"api_cause","route":"/api/search","reason":"search_query_failed","error":"TimeoutError"}
```

Logs hold **only** the route, method, status, duration, a reason code and the error's class name.
Never an IP, query string, request body, polygon, notes or error message (it may contain SQL or a
database host). Tests check this (`tests/unit/api/log.test.ts`).

**Where to see route errors:** Vercel → project → **Logs**, filter **Level: Error** (or search
`api_error`); **Observability** shows error rates per route; the **Firewall** overview shows
rate-limited traffic. On the Hobby plan runtime logs are kept for a short time; to keep them
longer, add a log drain on Pro (no code change: the lines are already structured JSON).

## Security headers

Set on every response in `next.config.ts` (`lib/security/headers.ts`):

- **Content-Security-Policy:** everything from this site only. MapLibre gets `worker-src blob:`
  and `img-src data: blob:`; `connect-src 'self'` because the map loads only our own API (add a
  host here if a basemap is ever added). `frame-ancestors 'none'`, `object-src 'none'`. Preview
  deployments also allow `vercel.live` for the Vercel toolbar; development allows `'unsafe-eval'`.
- **Trade-off:** `script-src` allows `'unsafe-inline'`. A nonce-based CSP would need every page
  rendered per request, which turns off Cache Components and Partial Prerendering (Next.js 16 CSP
  guide). Revisit with Next.js's hash-based (SRI) CSP once it is stable.
- Also `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`,
  `Referrer-Policy: strict-origin-when-cross-origin`, a `Permissions-Policy` turning off camera,
  microphone, payment and USB, and `Cross-Origin-Opener-Policy: same-origin`.
