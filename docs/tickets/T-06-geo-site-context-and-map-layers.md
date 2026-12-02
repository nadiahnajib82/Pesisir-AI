# T-6 · Geo: site context and map layers

**Labels:** `backend` `geo` · **GitHub issue:** [#6](https://github.com/nadiahnajib82/Pesisir-AI/issues/6) · **Index:** [all tickets](README.md)

## Summary
Turn a point or polygon into a `SiteContext` using PostGIS, and serve layers to the map.

## Scope
Split into two parts so engines stay pure (P1):
- **Data access (`lib/geo/queries`, server only):** runs the PostGIS queries against the **pinned** dataset versions and returns plain data
- **Context builder (`lib/geo`, pure):** turns that data into `SiteContext` + `LayerFinding[]`; unit-testable with fixtures and no database

Behaviour:
- **Point input (Module 1):** pilot-area check → UPZP lookup → `SiteContext` with `spatialUnit.scale = 'upzp'`; no polygon needed
- **Polygon input (Module 2):** validation (closed ring, no self-intersection, minimum vertices, single polygon); invalid → explicit error, no assessment
- Area (m² and ha) from PostGIS `geography`; the browser may show an instant preview area while drawing, but the server value is the one used in results and the report
- Pilot-area check → `inSupportedArea: Tri`; outside → coverage limitation, not results
- Overlays per layer using the layer's `overlay_op` from `datasets` (`ST_Intersects`, `ST_DWithin`, etc.)
- Layer not loaded, not pinned or not covering the site → `status: 'unavailable'`, **never** `clear`
- **Layer endpoint** (GeoJSON or vector tiles) for the map's layer toggles, simplified for display
- **Overview layer:** UPZP polygons with published NCVI value and class (when configured) for the national/state overview map (brief §6)

## Acceptance criteria
- [ ] Context builder has unit tests that need no database: valid/invalid polygons, outside-coverage, missing layer → `unavailable`
- [ ] Point-only input returns the UPZP and coverage status
- [ ] Demo Site A returns the setback overlap (0.4 ha) and mangrove distance (180 m) from the mockup
- [ ] Map toggles and the overview map load layers from the endpoint

## Review
Work on branch `t6-…`. Before merging, run `/review-ticket 6` in Claude Code: the local Sonnet reviewer checks the work against the acceptance criteria above and the shared rules ([`docs/REVIEW.md`](../REVIEW.md)). Fix every Blocking finding and rerun until the verdict is **Ready for human review**, then open the PR titled `[T-6] Geo: site context and map layers` with `Closes #6` (`/review-ticket 6 post` adds the review to it). Done when a person has approved and merged it.

## Depends on
[T-2](T-02-database-setup-neon-postgis.md), [T-3](T-03-config-layer-methodology-rules-and-active.md), [T-5](T-05-demo-seed-data.md)
