# T-5 · Demo seed data

**Labels:** `backend` `data` · **GitHub issue:** [#5](https://github.com/nadiahnajib82/Pesisir-AI/issues/5) · **Index:** [all tickets](README.md)

## Summary
Demo data so every feature can be built and tested before real data is authorised.

## Scope
- Demo datasets loaded through [T-4](T-04-data-import-pipeline.md), all `is_demo = true`, `status = draft`:
  - pilot-area mask, demo state/district, demo UPZPs with published NCVI values (enough UPZPs to show the overview map in [T-6](T-06-geo-site-context-and-map-layers.md)/[T-17](T-17-design-and-interface.md))
  - erosion, setback zone, land use and zoning, sensitive ecosystems
  - geology and sea-level rise deliberately **missing**, to exercise the `unavailable` path
  - demo place names and demo lots (for [T-8](T-08-place-and-lot-search.md))
- Draft config files: `cvi/methodology-0.1.0.json`, `dsi/criteria-0.1.0.json`, `rules/rules-0.1.0.json`, `matrix/issue-actions-0.1.0.json`, matching the mockup's "Demo Site A" scenario
- **Demo rule set must cover every checklist item**, because checklist items come only from rules (§8.6). Besides R-01 to R-05 shown on the compliance screen, add draft rules that trigger (or leave unresolved) the remaining mockup checklist items: drainage and stormwater (drainage outfall), ecological assessment (ecosystem nearby), Development Proposal Report / LCP (planning application), coastal erosion assessment (erosion exposure), geological/geotechnical assessment (geology missing → unresolved). Update the compliance mockup's rule count accordingly
- One-command seed for a fresh Neon branch
- No real place is presented as the pilot location (brief §11)

## Acceptance criteria
- [ ] A fresh preview branch is seeded automatically
- [ ] Demo Site A reproduces the mockup's figures: DSI 56.7%, coverage 78.9%, checklist Required 0 · Conditional 4 · To confirm 3
- [ ] Every checklist item in the demo traces back to a rule id
- [ ] Everything seeded is flagged demo/draft

## Review
Work on branch `t5-…`. Before merging, run `/review-ticket 5` in Claude Code: the local Sonnet reviewer checks the work against the acceptance criteria above and the shared rules ([`docs/REVIEW.md`](../REVIEW.md)). Fix every Blocking finding and rerun until the verdict is **Ready for human review**, then open the PR titled `[T-5] Demo seed data` with `Closes #5` (`/review-ticket 5 post` adds the review to it). Done when a person has approved and merged it.

## Depends on
[T-3](T-03-config-layer-methodology-rules-and-active.md), [T-4](T-04-data-import-pipeline.md)
