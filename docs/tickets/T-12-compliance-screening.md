# T-12 · Compliance screening

**Labels:** `backend` `engine` · **GitHub issue:** [#12](https://github.com/nadiahnajib82/Pesisir-AI/issues/12) · **Index:** [all tickets](README.md)

## Summary
Statutory rule matching and prohibitions (§8.4, brief §9–10). Pure engine.

## Scope
- Rule triggered when jurisdiction, development types and all typed triggers match `SiteContext` / inputs
- Trigger depending on an `unavailable` layer → `unresolved`, not `not_triggered`
- `verifiedProhibition` only when severity `prohibited` **and** `verified` **and** `triggered`
- Draft prohibitions shown as "potential restriction — unverified"
- Engine does not read the DSI; high vulnerability alone never creates a prohibition

## Acceptance criteria
- [ ] Tests: verified prohibition detected; draft prohibition never definitive; missing layer → `unresolved`
- [ ] Demo Site A reproduces R-01 to R-05 results from the mockup, plus the extra demo rules from [T-5](T-05-demo-seed-data.md)

## Review
Work on branch `t12-…`. Before merging, run `/review-ticket 12` in Claude Code: the local Sonnet reviewer checks the work against the acceptance criteria above and the shared rules ([`docs/REVIEW.md`](../REVIEW.md)). Fix every Blocking finding and rerun until the verdict is **Ready for human review**, then open the PR titled `[T-12] Compliance screening` with `Closes #12` (`/review-ticket 12 post` adds the review to it). Done when a person has approved and merged it.

## Depends on
[T-3](T-03-config-layer-methodology-rules-and-active.md), [T-6](T-06-geo-site-context-and-map-layers.md)
