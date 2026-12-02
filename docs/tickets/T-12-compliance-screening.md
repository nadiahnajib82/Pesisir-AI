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

## Depends on
[T-3](T-03-config-layer-methodology-rules-and-active.md), [T-6](T-06-geo-site-context-and-map-layers.md)
