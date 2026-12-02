# T-2 · Database setup: Neon + PostGIS

**Labels:** `backend` `database` · **GitHub issue:** [#2](https://github.com/nadiahnajib82/Pesisir-AI/issues/2) · **Index:** [all tickets](README.md)

## Summary
Create the Neon database, turn on PostGIS and define the schema for spatial data and saved assessments.

## Scope
- Neon project; enable the `postgis` and `pg_trgm` extensions
- Migrations (Drizzle proposed, with custom PostGIS geometry types) for:
  - `datasets` — id, version, title, custodian, published, coverage, source CRS, scale, licence, limitations, `status` (draft/verified), `is_demo`, plus the fields §8.1 needs to drive overlays:
    - `layer_id` — stable id engines refer to (e.g. `setback-zone`)
    - `overlay_op` — `intersects` / `within` / `distance` / `contains`
    - `used_by` — which CVI parameters, DSI criteria and rule triggers read this layer
    - `attribute_map` — which feature attributes engines read and what they mean
  - `layer_features` — `dataset_id` + `dataset_version`, `geom` (geometry, EPSG:4326), `attributes` jsonb
  - `admin_areas` — states, districts, UPZPs (with published NCVI value and publication reference) and the pilot-area mask, each tied to a dataset version
  - `places` and `lots` — for search (see [T-8](T-08-place-and-lot-search.md))
  - `assessments` — id, inputs jsonb (without free-text notes), config versions, dataset versions, result jsonb, `is_demo`, created_at, `expires_at`
- **Active dataset pin:** a dataset version is immutable once imported. `data/active.json` ([T-3](T-03-config-layer-methodology-rules-and-active.md)) also pins the active version of each dataset id, and every query filters by the pinned version. So the same inputs + same pinned versions always read the same features
- GiST spatial indexes on every geometry column
- Database connection helper usable only from server code (route handlers)
- `DATABASE_URL` as a Vercel environment variable, never exposed to the browser
- Neon branch per Vercel preview deployment, seeded with demo data

## Acceptance criteria
- [ ] Migrations run cleanly on a fresh Neon branch
- [ ] Every PR preview gets its own database branch; previews never write to production
- [ ] Importing a new dataset version does not change results until `active.json` is updated
- [ ] No database credentials appear in client bundles

## Review
Work on branch `t2-…`. Before merging, run `/review-ticket 2` in Claude Code: the local Sonnet reviewer checks the work against the acceptance criteria above and the shared rules ([`docs/REVIEW.md`](../REVIEW.md)). Fix every Blocking finding and rerun until the verdict is **Ready for human review**, then open the PR titled `[T-2] Database setup: Neon + PostGIS` with `Closes #2` (`/review-ticket 2 post` adds the review to it). Done when a person has approved and merged it.

## Depends on
[T-1](T-01-foundations-domain-types-test-setup-ci.md), [T-19](T-19-decision-record-neon-server-side-engines.md)
