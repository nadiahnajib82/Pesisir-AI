# PesisirAI

**Plan Smart. Protect Better.** A GeoAI coastal planning decision-support MVP.

This repository holds the PesisirAI MVP, built with Next.js 16, React, TypeScript and Tailwind CSS. The screens are still **clickable mockups**: every value on screen is illustrative demo data. The shared domain types, test setup and CI are in place (T-1); the database, engines and map arrive in later tickets.

- Scope and rules: [PROJECT_BRIEF.md](PROJECT_BRIEF.md)
- Architecture: [ARCHITECTURE.md](ARCHITECTURE.md)
- Build tickets: [docs/tickets/](docs/tickets/README.md)
- Review process: [docs/REVIEW.md](docs/REVIEW.md)
- Database (Neon + PostGIS): [docs/database.md](docs/database.md)
- Importing agency datasets: [docs/data-import.md](docs/data-import.md)

## Before you write code

**Read [AGENTS.md](AGENTS.md) first.** This project uses **Next.js 16**, whose APIs and conventions differ from older versions. Check the bundled docs in `node_modules/next/dist/docs/` before writing routes, route handlers or config.

The shared rules every ticket follows are in [docs/tickets/README.md](docs/tickets/README.md). The ones enforced by lint:

- Engine folders (`lib/cvi`, `lib/ncvi`, `lib/suitability`, `lib/compliance`, `lib/checklist`, `lib/matrix`, `lib/assessment`, `lib/geo` except `lib/geo/queries`) import no React, Next.js, database client, network or file access, and never read the clock or use randomness.
- `lib/` and `types/` never import React or the interface.
- No `any`.

## Project layout

| Path | Holds |
| --- | --- |
| `app/` | Pages and (later) route handlers |
| `components/` | Interface components |
| `types/` | Shared domain types — `import type { … } from '@/types'` |
| `lib/` | Engines and helpers (`lib/i18n/msg.ts` builds translatable `Msg` values) |
| `lib/geo/queries/` | Server-only database access (the only place a DB client is allowed) |
| `drizzle/` | SQL migrations and their rollbacks ([docs/database.md](docs/database.md)) |
| `scripts/` | Database migrate/seed/import scripts and the client-bundle check |
| `tests/unit`, `tests/config`, `tests/reference` | Vitest tests (`npm test`) |
| `tests/db` | Database integration tests (`npm run test:db`, disposable Neon branch only) |
| `tests/components` | Component tests in jsdom, part of `npm test` (the report/results agreement snapshot lives here) |
| `tests/e2e` | Playwright journey (`npm run test:e2e`), run in CI on each pull request's Vercel preview ([`tests/e2e/README.md`](tests/e2e/README.md)) |
| `tests/e2e` | Playwright journey tests (T-17) |
| `docs/` | Tickets and the review process |

## Run locally

Requires Node.js 22 or later (CI and Vercel use the version in `.nvmrc`).

```bash
npm install
npm run dev
```

Then open http://localhost:3000. For environment variables, copy `.env.example` to `.env.local`.

## Checks

The same checks run in GitHub Actions on every pull request:

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

`npm run test:watch` runs the tests in watch mode.

## Importing a dataset

Agency datasets (shapefile, GeoJSON or CSV, in any CRS PostGIS knows, e.g. GDM2000 RSO or
Cassini) are loaded with one command per dataset version:

```bash
npm run db:import -- path/to/manifest.json --dry-run   # check everything, save nothing
npm run db:import -- path/to/manifest.json             # import and seal the new version
```

The manifest states every `datasets` field (source CRS, `layerId`, `overlayOp`, `usedBy`,
`attributeMap`, …); the import is refused if any is missing. Features are reprojected to
EPSG:4326, invalid geometries are repaired (or the import is rejected) and listed in the
report. A new version changes no results until `data/active.json` pins it in a reviewed
pull request. Full steps: [docs/data-import.md](docs/data-import.md).

## Screens

| Route | Screen |
| --- | --- |
| `/` | Home / dashboard |
| `/vulnerability` | Coastal vulnerability (Module 1) |
| `/suitability` | Development site setup (Module 2) |
| `/results` | Results summary |
| `/results/scorecard` | DSI scorecard |
| `/results/compliance` | Compliance and actions |
| `/results/checklist` | Submission checklist |
| `/report` | A4 report preview (prints to PDF) |
| `/data` | Data and methodology |

## Assessment API (T-14)

| Route | What it does |
| --- | --- |
| `POST /api/assess` | Runs an assessment for an `AssessmentInput` and returns one `AssessmentResult` |
| `GET /api/assess?a=…` | The same, from a share link: `a` carries the inputs, so opening it recomputes the result. Nothing is stored |
| `POST /api/assessments` | Saves a result for sharing (inputs too large for a link). No notes; expires after 100 days |
| `GET /api/assessments/{id}` | A saved result, until it expires |
| `GET /api/cron/cleanup-assessments` | Daily Vercel Cron job that deletes expired saved results (needs `CRON_SECRET`) |

The results pages and the A4 report load the same result object through `resultForPage()` (`lib/geo/queries/page-result.ts`).

## Status

Mockup screens. Numbers, places, rule sources and dataset versions are placeholders and must not be read as an official assessment. PesisirAI provides preliminary decision support and does not grant planning approval.
