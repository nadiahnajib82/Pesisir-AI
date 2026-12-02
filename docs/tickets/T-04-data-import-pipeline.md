# T-4 · Data import pipeline

**Labels:** `backend` `data` · **GitHub issue:** [#4](https://github.com/nadiahnajib82/Pesisir-AI/issues/4) · **Index:** [all tickets](README.md)

## Summary
A repeatable way to bring agency datasets into Neon.

## Scope
- Script(s) that take shapefile, GeoJSON or CSV and load them into `layer_features` / `admin_areas`
- Reproject to EPSG:4326 and record the source CRS (e.g. RSO / Cassini) in the `datasets` row
- Fix or reject invalid geometries, with a report of what was changed
- **Refuse** to import a dataset without a complete `datasets` record, including `layer_id`, `overlay_op`, `used_by` and `attribute_map`
- Each import creates a new immutable dataset version; it never overwrites an old one and does not become live until `active.json` pins it
- Document the steps in `README.md`

## Acceptance criteria
- [ ] Importing a sample shapefile in a projected CRS produces correct EPSG:4326 features
- [ ] Import without complete metadata fails with a clear message
- [ ] Old dataset versions remain queryable after a new import

## Review
Work on branch `t4-…`. Before merging, run `/review-ticket 4` in Claude Code: the local Sonnet reviewer checks the work against the acceptance criteria above and the shared rules ([`docs/REVIEW.md`](../REVIEW.md)). Fix every Blocking finding and rerun until the verdict is **Ready for human review**, then open the PR titled `[T-4] Data import pipeline` with `Closes #4` (`/review-ticket 4 post` adds the review to it). Done when a person has approved and merged it.

## Depends on
[T-2](T-02-database-setup-neon-postgis.md), [T-3](T-03-config-layer-methodology-rules-and-active.md)
