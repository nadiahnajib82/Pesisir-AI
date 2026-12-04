# 0001 · Neon + PostGIS, server-side engines and sharing

**Status:** Accepted, 2 December 2026 (ticket [T-19](../tickets/T-19-decision-record-neon-server-side-engines.md), GitHub issue #19)
**Retention:** saved assessments are kept for **100 days**, agreed by the project owner on 2 December 2026 (see [Saved assessments](#saved-assessments)).
**Updates:** [`PROJECT_BRIEF.md`](../../PROJECT_BRIEF.md) §4, §11, §12, §17 and [`ARCHITECTURE.md`](../../ARCHITECTURE.md) P1, P8, §2, §3, §5, §6.2, §9, §11.1, §13 and ADR-01, ADR-02, ADR-08, ADR-09, ADR-10.

## In plain words

The first design kept every map layer as a file that the browser downloads, and ran every calculation in the browser. That is the simplest possible setup, and the brief asked for it unless the MVP showed a real need for a database.

The build tickets show that need. So:

- **Map layers, admin areas, places, lots and saved assessments** live in a hosted database: **Neon Postgres with the PostGIS spatial extension**.
- **The assessment engines run on the server** (in Next.js route handlers), next to the database. They are still pure functions: the server loads the data first and hands it to them.
- **Methodology and rules stay in git** as versioned JSON files, exactly as before. Nobody edits a weight or a rule in the database.
- **Sharing still works by link**, with nothing stored. Saving a result is optional and the saved copy expires.

## The demonstrated MVP need

The brief (§12) says to avoid databases "unless a demonstrated MVP need requires them". Four needs in the tickets cannot be met well with static files in the browser:

| Need | Why static files in the browser fall short | Ticket |
|---|---|---|
| **Layer size** | Real coastal layers (erosion, land use, geology, sensitive areas, setback zones) are detailed polygons. Shipping all of them to every visitor makes the first page load slow, and overlaying them in the browser is slow on phones. PostGIS answers "does this site intersect this layer?" with a spatial index and returns only the answer. | [T-6](../tickets/T-06-geo-site-context-and-map-layers.md) |
| **Lot search** | "Search place or lot" needs fuzzy matching over every lot number and place name in the pilot area. As a static file that is the whole cadastral list in every browser. In Postgres it is an indexed `pg_trgm` query that returns ten results. | [T-8](../tickets/T-08-place-and-lot-search.md) |
| **Saved assessments** | A planner may want to keep a result and send it on, with the exact data and rule versions it used. A URL can carry the inputs, but not a frozen copy of the result. That needs somewhere to store it. | [T-14](../tickets/T-14-orchestrator-and-assessment-api.md) |
| **Data that should not ship to every browser** | Cadastral (lot) boundaries and some agency layers may be licensed for use in the tool but not for redistribution. Anything in `public/` can be downloaded in full by anyone. Server-side queries return only what one assessment needs. | [T-8](../tickets/T-08-place-and-lot-search.md), [T-21](../tickets/T-21-validation-register-methodology-data-and-rules.md) |

Once the data sits on the server, running the engines there too is the natural step: the same request loads the site context and computes the result, and the screen and the printed report still receive the same result object.

## What changes and what stays

| | Before (brief v1.0, architecture v0.1) | Now |
|---|---|---|
| Map layers, admin areas | GeoJSON files in `data/layers`, shipped to the browser | Rows in Neon (PostGIS), EPSG:4326, GiST-indexed; the map gets simplified layers from an endpoint |
| Places and lots | Not covered | Neon tables with `pg_trgm` fuzzy search |
| Dataset metadata | `data/metadata/datasets.json` | The `datasets` table: one row per dataset **version** |
| Which dataset version is live | Implicit (whatever file is in the repo) | Pinned in `data/active.json`; every query filters by the pin |
| Methodology, DSI criteria and weights, rules, decision matrix, open items | Versioned JSON in `data/` | **Unchanged**: versioned JSON in `data/`, pinned by `data/active.json` |
| Assessment engines | Run in the browser | Run on the server in route handlers; still pure functions |
| Spatial analysis | Turf.js | PostGIS for results; Turf.js only for instant previews in the browser (for example the area while drawing) |
| Sharing | Inputs encoded in the URL, nothing stored | Unchanged by default; optional save with an expiry |
| Public API routes | Only `/api/explain` | Assess, search, upload, layers, data and explain, all rate-limited |

### What stays static, and why

The methodology (CVI/NCVI parameters and classes), the DSI criteria and weights, the planning rules, the decision matrix and the validation register (`data/open-items.json`) stay as **versioned JSON in git**. Changing any of them is a reviewed pull request that adds a new versioned file and updates `data/active.json`. This keeps every methodology change visible in the history, reviewable line by line, and tied to the code that reads it. Putting them in the database would hide changes from review and add an admin screen the MVP does not need.

## How it is built (as built in T-2, PR #23; recheck when T-2 merges)

Details and setup steps are in `docs/database.md`, added by T-2.

- **Neon project** `PesisirAI` in **Singapore** (`aws-ap-southeast-1`), the closest Neon region to Malaysia. Postgres 18 with the `postgis` and `pg_trgm` extensions.
- **Schema and migrations** with Drizzle. Migrations are SQL files in `drizzle/` with rollbacks in `drizzle/down/`, reviewed in pull requests. CI applies, rolls back and re-applies them on a fresh PostGIS database for every pull request.
- **Server-only access.** Only `lib/geo/queries/` creates a database client; its files start with `import 'server-only'`. ESLint blocks database imports in engines and `components/`, and a build step fails if a connection string appears in the browser bundle.
- **Sealed, immutable dataset versions.** An import adds a `datasets` row, loads its rows, then seals the version. Database triggers then reject any change to that version. A correction is a new version.
- **Active dataset pins.** `data/active.json` pins the live version of each dataset id, next to the config versions. Every spatial query filters by the pinned, sealed version (`pinnedRowsFilter`). Importing a new version changes no result until a reviewed pull request moves the pin. Same inputs + same pins → same features → same result.
- **Per-preview database branches.** The Neon-managed Vercel integration gives every preview deployment its own Neon branch (`preview/<git-branch>`), copied from `production`, migrated and seeded with demo data during the build. Production deploys migrate the `production` branch. A preview refuses to connect if its connection string points at the production host.
- **Environment variables:** `DATABASE_URL` (pooled, used by the app), `DATABASE_URL_UNPOOLED` (direct, for migrations) and `PRODUCTION_DATABASE_HOST` (set for Preview only; the guard above). None of them is ever prefixed `NEXT_PUBLIC_`.

## Saved assessments

- **Default sharing is unchanged:** the link encodes the inputs, and opening it recomputes the result against the pinned versions. Nothing is stored.
- **Saving is optional.** A saved row holds the inputs, the config and dataset versions used, the result, the demo flag, `created_at` and `expires_at`.
- **No free-text notes are stored.** The database rejects a `notes` key anywhere in the saved inputs, and the save route strips it first. Notes can contain personal details; the tool has no need to keep them.
- **Retention: 100 days, agreed** by the project owner on 2 December 2026 (90 days was proposed first). `expires_at` defaults to 100 days after saving, and a scheduled clean-up deletes expired rows ([T-14](../tickets/T-14-orchestrator-and-assessment-api.md)). T-2's first migration used the 90-day proposal; the default is changed to 100 days before T-2 merges. Changing it later is a one-line default in the schema plus the value in config.
- **No accounts.** A saved assessment is reached by its unguessable id. There is no list of other people's assessments.

## Protecting the public routes

The site is public with no login, and the API routes reach the database or a paid AI provider. **Choice for [T-20](../tickets/T-20-public-api-protection-limits-and-monitoring.md): Vercel Firewall rate-limit rules, keyed by IP, on `/api/*`**, rather than hand-written rate limiting in a Next.js `proxy.ts` (Next.js 16's new name for middleware).

- Firewall rules stop excess requests at Vercel's edge, before a function runs or the database wakes up, so abuse costs neither compute nor Neon CU-hours.
- Serverless functions keep no shared memory, so an in-app limiter would need an extra store (another service, or a write to Neon on every request).
- Where a route needs its own limit (for example `/api/explain`), it calls `checkRateLimit` from `@vercel/firewall` with a rule id set in the Vercel dashboard.
- The AI daily spend cap, request size limits, input validation and query timeouts stay in the app (T-20).
- Which rules the current Vercel plan includes is checked in T-20. If the plan does not include enough rules, T-20 records the fallback it uses. **Checked in T-20:** Hobby allows one rate-limit rule per project, Pro 40. T-20 uses one rule on `/api/*`; the per-IP AI limit uses the `ai_usage` counters in Neon instead of a second rule ([`docs/api-protection.md`](../api-protection.md)).

## Cost

- **Neon: Free plan** (permanent, no credit card). At the time of writing it gives each project 1 GB of Postgres storage, up to 10 branches, 5 GB of network transfer a month and a monthly allowance of compute hours. The compute scales to zero when idle, so a demo with light traffic uses little of it. If an allowance runs out, the compute pauses until the next month (or storage stops accepting writes); nothing is charged.
- **Watch points:** previews each take a branch, so "Automatically delete obsolete Neon branches" stays on to stay under 10. Full-resolution national layers could pass 1 GB; the pilot area and display simplification keep the MVP well under that.
- **If the MVP outgrows Free:** Neon's paid plans are pay-as-you-go, metered hourly, with no monthly minimum. Moving up is a plan change, not a migration.
- **Vercel:** no new paid product. Firewall rate-limit rules are part of the Vercel platform; the plan's allowance is checked in T-20.
- **No paid geocoding:** lot and place search run in our own database (P8).

## Consequences

- The app no longer works fully offline from static files: assessments, search and layers need the database. If the database is unreachable, the app says so; it never shows an empty result as "no conflict".
- One more service to run. Neon's branch restore, the reviewed migrations and the sealed versions keep it recoverable.
- Engines stay pure and unit-testable without a database: data access in `lib/geo/queries/`, context building in `lib/geo/`, engines in their own folders.
- Results stay reproducible: a result records every dataset, methodology, DSI and rule version it used, and sealed versions never change.

## Alternatives considered

| Option | Why not |
|---|---|
| Keep static GeoJSON in the browser | Fails on layer size, lot search and licensed data (see the needs above) |
| Static files on the server, engines in route handlers | Solves licensing, but lot search and overlays would load whole files into each function; no place for saved results |
| Vector tiles only | Good for drawing the map, but cannot answer overlay or search questions or store results |
| Another hosted Postgres (Supabase, Vercel Postgres) | Would work. Neon has a free plan, a Singapore region, PostGIS, database branches per preview and a managed Vercel integration |
