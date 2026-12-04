# Demo seed data (T-5)

Demo data so every feature can be built and tested before real data is authorised.
**Nothing here is real or verified.** Every dataset is flagged `is_demo` and `draft`, and
every pinned config file is `draft`, so the demo banner appears wherever it is used
(ARCHITECTURE.md §9.3).

## One command

```bash
npm run db:setup    # fresh Neon branch: migrate, then seed
npm run db:seed     # seed only (after db:migrate)
```

- Vercel runs `db:setup` in every build (`npm run vercel-build`), so **every preview's own Neon
  branch is seeded automatically**.
- **Never on production:** the seed is skipped on a production build (`VERCEL_ENV=production`)
  and when `DATABASE_URL` is the `PRODUCTION_DATABASE_HOST` endpoint.
- **Idempotent:** dataset versions already present are left alone (they are immutable).
- Every dataset goes **through the import pipeline** ([`docs/data-import.md`](data-import.md)):
  each one is validated, reprojected from UTM to EPSG:4326 and sealed, like a real import.

Code: [`scripts/db-seed-demo.ts`](../scripts/db-seed-demo.ts) (command),
[`scripts/seed/demo-seed.ts`](../scripts/seed/demo-seed.ts) (seeding, pin check, production guard).

## Where it is

A **made-up coastline in open sea**, about 105.0°E, 6.5°N, roughly 300 km from any land. It
was put there on purpose, so it cannot be mistaken for a real place or shown as the pilot
location (brief §11). Names are all fictional: *Negeri Demo*, *Daerah Demo Barat / Timur*,
*UPZP Demo 01–06*, *Kampung Demo Pantai*, *Lot 1001*… The real pilot area is still an open
item (T-21).

## What is seeded

Sources and manifests live in [`scripts/seed/demo/`](../scripts/seed/demo). The GeoJSON is
written by [`make.ts`](../scripts/seed/demo/make.ts) (`npx tsx scripts/seed/demo/make.ts`);
the manifests are written by hand. All versions are `0.1.0-demo` and pinned in
[`data/active.json`](../data/active.json).

| Dataset id | Table · layer id | Contents |
|---|---|---|
| `pilot-area` | `admin_areas` (`pilot_mask`) | Demo pilot coverage |
| `admin-boundaries` | `admin_areas` (`state`, `district`) | Negeri Demo, two districts |
| `upzp` | `admin_areas` (`upzp`) | 6 UPZPs with illustrative published NCVI values, for the overview map |
| `erosion` | `layer_features` · `erosion` (distance) | 3 shoreline segments: critical, significant, and one next to Demo Site A not yet classified |
| `setback-zone` | `layer_features` · `setback-zone` (intersects) | 60 m coastal setback strip |
| `land-use-zoning` | `layer_features` · `land-use-zoning` (intersects) | Tourism, residential, agriculture, aquaculture zones |
| `sensitive-ecosystems` | `layer_features` · `sensitive-ecosystems` (distance) | Two mangrove stands (one protected) and a seagrass bed |
| `place-names` | `places` | 5 demo places for search (T-8) |
| `cadastral-lots` | `lots` | 4 demo lots; **Lot 1001 is Demo Site A** |

**Deliberately missing:** `geology` and `sea-level-rise`. The config still reads them, so they
exercise the `unavailable` path: hazard exposure and geological stability give *insufficient
information*, and R-10 stays *unresolved*.

## Draft config

| File | Holds |
|---|---|
| `data/cvi/methodology-0.1.0.json` | Published NCVI from the `upzp` dataset; CVIp with the draft `cvi.physical.rfzppn2` formula and illustrative scores; no class boundaries |
| `data/dsi/criteria-0.1.0.json` | The mockup's 9 criteria and illustrative weights (total 100); no bands |
| `data/rules/rules-0.1.0.json` | R-01 to R-10, all draft, sources to be confirmed |
| `data/matrix/issue-actions-0.1.0.json` | The brief §9 pathways for the seven issue types, and which criterion outcomes and rule findings raise each (`raisedBy`) |

### Rules and the checklist

Checklist items come only from the `requiredDocuments` of triggered or unresolved rules
(ARCHITECTURE.md §8.6). A trigger on a missing layer, or a `where` comparison on a `null`
attribute, is unknown, so its rule is *unresolved* (shown under "To confirm"), never "not
triggered".

| Rule | Trigger | Demo Site A | Checklist item |
|---|---|---|---|
| R-01 Coastal setback | in `setback-zone` | triggered | none (layout review, matrix) |
| R-02 Prescribed activity screening | coastal works + ESA rank 1–2 within 1 km | unresolved: the mangrove 180 m away has no ESA rank | EIA screening (JAS) · to confirm |
| R-03 Protected mangrove area (prohibited, draft) | in a protected ecosystem | not triggered | — |
| R-04 Coastal engineering works | activity selected | triggered | Coastal engineering / hydraulic study (JPS) · conditional |
| R-05 Reclamation approval | activity selected | not triggered | — |
| R-06 Drainage outfall to sea | activity selected | triggered | Drainage and stormwater assessment (JPS / PBT) · conditional |
| R-07 Mangrove nearby | mangrove within 500 m | triggered | Ecological assessment and consultation · conditional |
| R-08 Planning application | in a zoned area | triggered | Development Proposal Report (LCP) (PBT / PLANMalaysia) · conditional |
| R-09 Erosion exposure | critical/significant erosion within 200 m | unresolved: the adjacent segment has no class | Coastal erosion assessment (JPS) · to confirm |
| R-10 Geological instability | on soft ground (`geology`) | unresolved: layer not loaded | Geological / geotechnical assessment (JMG) · to confirm |

## Demo Site A

The input is [`scripts/seed/demo/demo-site-a.json`](../scripts/seed/demo/demo-site-a.json):
tourism, with building near the shoreline, coastal engineering works and a drainage outfall.

| Figure (mockup) | Value | Checked in |
|---|---|---|
| Site area | 4.62 ha | `tests/db/demo-seed.test.ts`, `tests/db/site-context.test.ts` |
| Inside the setback zone | 0.4 ha | `tests/db/demo-seed.test.ts`, `tests/db/site-context.test.ts` |
| Nearest mangrove | 180 m | `tests/db/demo-seed.test.ts`, `tests/db/site-context.test.ts` |
| UPZP and published NCVI | DEMO-UPZP-04, 2.84 | `tests/db/demo-seed.test.ts`, `tests/db/site-context.test.ts` |
| DSI · coverage | 56.7% · 78.9% (preliminary, no class) | `tests/reference/demo-site-a.test.ts` |
| Checklist | Required 0 · Conditional 4 · To confirm 3 | `tests/reference/demo-site-a.test.ts`, `tests/reference/demo-site-a-checklist-matrix.test.ts` (engine) |
| Decision matrix | Setback conflict · erosion exposure · ecosystem overlap · missing information | `tests/reference/demo-site-a-checklist-matrix.test.ts` |

The database test measures the site through `lib/geo` (`loadSiteContext`, the app's own code path, T-6) after a real seed and compares the result with
[`tests/reference/demo-site-a/facts.json`](../tests/reference/demo-site-a/facts.json). The
reference test runs the pinned config on those facts, with no database, and checks the
expected results in [`expected.json`](../tests/reference/demo-site-a/expected.json). The
DSI criterion outcomes and the rule results there are what T-6, T-11, T-12 and T-13 must
reproduce with the real engines. `tests/reference/demo-site-a/evaluate.ts` is only a test
oracle for the rule triggers, not the compliance engine.

If the demo geometry changes on purpose, regenerate and re-measure:

```bash
npx tsx scripts/seed/demo/make.ts
UPDATE_DEMO_FACTS=1 npm run test:db   # on a disposable database; then review the facts.json diff
```

Changing a demo dataset means a new version (e.g. `0.2.0-demo`) and a new pin, like any
dataset: sealed versions never change.
