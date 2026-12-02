# T-7 · Site boundary upload

**Labels:** `backend` `geo` · **GitHub issue:** [#7](https://github.com/nadiahnajib82/Pesisir-AI/issues/7) · **Index:** [all tickets](README.md)

## Summary
Let users upload a site boundary instead of drawing it ("Upload boundary" on the suitability screen).

## Scope
- Accept GeoJSON, KML and zipped shapefile
- **File size cap** that fits within Vercel's request body limit (to confirm against current Vercel limits), plus a vertex limit; reject other file types
- Reproject to EPSG:4326 when the file declares another CRS
- Reject multi-part or multiple features with a clear message
- Pass the result through [T-6](T-06-geo-site-context-and-map-layers.md) validation and return it as the site polygon
- Uploaded files are not stored after processing
- Rate limited ([T-20](T-20-public-api-protection-limits-and-monitoring.md))

## Acceptance criteria
- [ ] Each supported format produces the same polygon for the same boundary
- [ ] Invalid, oversized or multi-part files give a clear, translatable error
- [ ] Uploaded site behaves exactly like a drawn one downstream

## Review
Work on branch `t7-…`. Before merging, run `/review-ticket 7` in Claude Code: the local Sonnet reviewer checks the work against the acceptance criteria above and the shared rules ([`docs/REVIEW.md`](../REVIEW.md)). Fix every Blocking finding and rerun until the verdict is **Ready for human review**, then open the PR titled `[T-7] Site boundary upload` with `Closes #7` (`/review-ticket 7 post` adds the review to it). Done when a person has approved and merged it.

## Depends on
[T-6](T-06-geo-site-context-and-map-layers.md)
