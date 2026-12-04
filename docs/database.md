# Database: Neon + PostGIS (T-2)

PesisirAI keeps map layers, admin areas, places/lots and saved assessments in **Neon
Postgres with PostGIS**. Methodology and rules stay as versioned JSON in git (`data/`).

| Piece | Where |
|---|---|
| Table definitions | [`lib/geo/queries/schema.ts`](../lib/geo/queries/schema.ts) |
| Migrations (SQL, reviewed in PRs) | [`drizzle/`](../drizzle) · rollbacks in [`drizzle/down/`](../drizzle/down) |
| Server-only connection | [`lib/geo/queries/db.ts`](../lib/geo/queries/db.ts) |
| Preview-vs-production guard | [`lib/geo/queries/target.ts`](../lib/geo/queries/target.ts) |
| Active-version filter | [`lib/geo/queries/pins.ts`](../lib/geo/queries/pins.ts), [`features.ts`](../lib/geo/queries/features.ts) |
| Demo seed for previews (T-5) | [`scripts/db-seed-demo.ts`](../scripts/db-seed-demo.ts), data in [`scripts/seed/demo/`](../scripts/seed/demo) · what it holds in [`docs/demo-data.md`](demo-data.md) |
| Site context and map layers (T-6) | queries in [`lib/geo/queries/site.ts`](../lib/geo/queries/site.ts), [`layers.ts`](../lib/geo/queries/layers.ts) · pure builder in [`lib/geo/`](../lib/geo) · routes `/api/layers`, `/api/layers/{layerId}`, `/api/overview` · see [`docs/geo.md`](geo.md) |
| State and district list (T-17) | query in [`lib/geo/queries/admin.ts`](../lib/geo/queries/admin.ts), grouping in [`lib/geo/admin.ts`](../lib/geo/admin.ts) · route `/api/admin-areas` |
| Place and lot search (T-8) | query in [`lib/geo/queries/search.ts`](../lib/geo/queries/search.ts) (`pg_trgm`) · route `/api/search` · see [`docs/geo.md`](geo.md#place-and-lot-search-t-8) |
| Import pipeline (T-4) | [`scripts/db-import.ts`](../scripts/db-import.ts), [`scripts/import/`](../scripts/import) · how-to in [`docs/data-import.md`](data-import.md) |

## Rules

- **Server only.** Only `lib/geo/queries/` creates a database client. Its modules start
  with `import 'server-only'`, ESLint blocks database imports in engines and `components/`,
  and `npm run check:bundle` fails the build if a connection string appears in the browser
  bundle. Never prefix a database variable with `NEXT_PUBLIC_`.
- **EPSG:4326 everywhere**, with a GiST index on every geometry column.
- **Dataset versions are immutable.** An import adds a `datasets` row, loads its rows, then
  sets `sealed_at`. Database triggers then reject any change to that version's rows or
  metadata (only `status` draft → verified may change). A correction is a new version.
- **Every spatial query filters by the pinned version** from `data/active.json` (T-3) using
  `pinnedRowsFilter`. Unsealed or unpinned versions are never read. Importing a new
  version changes no results until a reviewed PR updates `active.json`.
- **Saved assessments** never contain free-text notes: the database rejects a `notes` key at
  any depth of `inputs`. They expire after 100 days by default (agreed in T-19) (`expires_at`). The save
  route (`POST /api/assessments`, T-14) stores the canonical input, which never has notes, and
  keeps the database default for `expires_at`. Expired rows are never served
  (`GET /api/assessments/{id}` answers 404), and a daily Vercel Cron job
  (`/api/cron/cleanup-assessments`, `vercel.json`) deletes them. It needs `CRON_SECRET` set in
  the Vercel project (Production); without it the route refuses to run.
- **AI usage counters** (`ai_usage`, T-20) hold one row per day for the whole site and one per
  caller, keyed by a salted hash of the IP, never the address. Rows older than yesterday are
  deleted as new ones are written. See [`api-protection.md`](api-protection.md).
- **Query deadline:** the app's connection abandons any query after 8 s (T-20). Imports,
  migrations and seeding use the direct connection and are not limited.
- **One dataset per layer id.** A layer id (e.g. `setback-zone`) belongs to a single dataset
  id across all its versions, so a pinned layer never mixes two datasets' features.

## Environments

| Vercel environment | Neon branch | Who sets `DATABASE_URL` |
|---|---|---|
| Production | `main` (project default) | Neon integration on Vercel |
| Preview (every PR) | its own branch, created from `main` for each deployment | Neon integration on Vercel, per deployment |
| Local development | your own Neon branch (never `production`) | you, in `.env.local` |

Every Vercel build runs `npm run vercel-build`: `db:setup` (migrate → demo seed, the seed
skipped on production) → `next build` → bundle check. So each preview migrates and seeds
**its own** branch automatically, with the demo data set in [`docs/demo-data.md`](demo-data.md).

As a second line of defence, a preview refuses to connect if its `DATABASE_URL` points at
the production endpoint (`PRODUCTION_DATABASE_HOST`, set for Preview in Vercel). If that
variable is missing, previews refuse to connect at all.

**Production deploys migrate production.** Each production build applies any new
migrations to the `main` branch before the new version goes live; that is
intended. Running `npm run db:migrate` locally with the production `DATABASE_URL` would
do the same, so keep production credentials out of `.env.local`.

Locally, also set `PRODUCTION_DATABASE_HOST` in `.env.local`: `npm run db:seed` then
refuses to put demo data into production even if `DATABASE_URL` points there by mistake.
Without that variable the seed cannot recognise production.

### One-time setup (project owner) — done 3 Dec 2026

The database is the **Vercel-managed** Neon project `Pesisir-AI` (Free plan, Singapore
`aws-ap-southeast-1`, Postgres 18), installed from the Vercel Marketplace on the
`millenial-aunty` team. To recreate it:

1. Vercel → **Storage → Create → Neon**: Free plan, region Singapore, Managed Better Auth
   **off**, Realtime off.
2. **Connect Project** → `pesisir-ai`, environments **Production and Preview** (not
   Development: local work uses its own branch), **Create database branch for deployment:
   Preview** ticked, environment variable prefix **`DATABASE`** (gives `DATABASE_URL` and
   `DATABASE_URL_UNPOOLED`).
3. In Vercel → `pesisir-ai` → **Settings → Environment Variables**, set
   `PRODUCTION_DATABASE_HOST` for **Preview** only to the host of the `main` branch endpoint
   (`ep-….ap-southeast-1.aws.neon.tech`, no password).
4. Redeploy production once so it picks up `DATABASE_URL` and runs the migrations.

## Commands

```bash
npm run db:generate   # after editing schema.ts: writes a new migration in drizzle/
npm run db:migrate    # apply pending migrations to DATABASE_URL
npm run db:seed       # load the demo data set through the import pipeline (skipped on production; idempotent)
npm run db:setup      # a fresh branch in one go: db:migrate, then db:seed
npm run db:import -- manifest.json [--dry-run]   # import one dataset version (docs/data-import.md)
npm run test:db       # integration tests — DATABASE_URL must be a disposable branch
ALLOW_DB_ROLLBACK=yes npm run db:rollback-check   # undo every migration, re-apply (throwaway DB only)
```

CI (`.github/workflows/ci.yml`, job *migrations · database tests*) runs migrate, seed (twice),
rollback-check and `test:db` on a fresh PostGIS container for every pull request, so a
broken or irreversible migration fails the PR. The container runs PostGIS 3.5 on Postgres 17;
Neon runs Postgres 18. The migrate/seed scripts use node-postgres (`pg`) so they work with
both; the app itself uses Neon's serverless driver.

## Rolling back a migration

Prefer Neon's branch restore (Console → Branches → Restore to a time before the
migration). Otherwise run the matching files in `drizzle/down/` in reverse order and
delete their rows from `drizzle.__drizzle_migrations` — see
[`drizzle/down/README.md`](../drizzle/down/README.md).
