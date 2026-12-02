# T-19 · Decision record: Neon, server-side engines and sharing — update brief and architecture

**Labels:** `docs` `foundation` · **GitHub issue:** [#19](https://github.com/nadiahnajib82/Pesisir-AI/issues/19) · **Index:** [all tickets](README.md)

## Summary
The tickets move from the documented static, browser-only design to Neon + PostGIS with server-side engines. The brief defers "a complex spatial database" (brief §4) and says to avoid databases "unless a demonstrated MVP need requires them" (brief §12), and the architecture says the brief wins. This ticket records the need and brings both documents in line **before** [T-2](T-02-database-setup-neon-postgis.md) starts.

## Scope
- Write the decision record: the demonstrated MVP need (layer size, lot search, saved assessments, data that should not ship to every browser), cost (Neon plan), and what stays static (methodology and rules in git)
- **`PROJECT_BRIEF.md`:** §4 (database no longer deferred, scoped to the MVP), §11 (add cadastral/lot dataset), §12 (data layer: Neon + PostGIS, Turf.js only for in-browser previews), §17 (add cadastral data to the register)
- **`ARCHITECTURE.md`:**
  - P1 clarified (engines pure; data access separate), P8 updated
  - ADR-01 (engines run on the server), ADR-02 (layers in Neon, config in git), ADR-08 (URL sharing kept; optional saved results with retention); add ADRs for active dataset pins and rate limiting
  - §2 system diagram, §3 tech stack (Neon, PostGIS, Drizzle), §5 repo structure (`lib/geo/queries`, `data/open-items.json`), §6.2 where it runs, §9 (dataset metadata fields, active dataset pins), §11.1 screens (add `/data`) and app state, §13 deployment and env vars
- Agree the retention period for saved assessments (proposed 90 days)

## Acceptance criteria
- [ ] Brief and architecture no longer contradict the tickets
- [ ] Decision record merged before [T-2](T-02-database-setup-neon-postgis.md) work is merged

## Review
Work on branch `t19-…`. Before merging, run `/review-ticket 19` in Claude Code: the local Sonnet reviewer checks the work against the acceptance criteria above and the shared rules ([`docs/REVIEW.md`](../REVIEW.md)). Fix every Blocking finding and rerun until the verdict is **Ready for human review**, then open the PR titled `[T-19] Decision record: Neon, server-side engines and sharing — update brief and architecture` with `Closes #19` (`/review-ticket 19 post` adds the review to it). Done when a person has approved and merged it.

## Depends on
None
