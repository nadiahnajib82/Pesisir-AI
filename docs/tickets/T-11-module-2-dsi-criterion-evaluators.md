# T-11 · Module 2: DSI criterion evaluators

**Labels:** `backend` `engine` · **GitHub issue:** [#11](https://github.com/nadiahnajib82/Pesisir-AI/issues/11) · **Index:** [all tickets](README.md)

## Summary
Small pure functions, one per criterion, named by evaluator id in the DSI config.

## Scope
- Evaluators in `lib/suitability/evaluators/` mapping `SiteContext` + `VulnerabilityResult` + development inputs → `CriterionOutcome` + evidence (`Msg[]`)
- Criteria from the mockup: coastal vulnerability, coastal setback, land-use compatibility, environmental sensitivity, hazard exposure, biodiversity, development activities, geological stability, aquaculture zone fit
- Unavailable input layer → `insufficient_information`, never `does_not_meet` or `meets`
- Module 2 reuses the Module 1 result; vulnerability is never re-run by the user
- Unknown evaluator id in config → config error

## Acceptance criteria
- [ ] Each evaluator has tests for meets / conditional / does not meet / insufficient information / not applicable
- [ ] Demo Site A produces the 9 rows shown in the mockup scorecard

## Review
Deliver as one PR titled `[T-11] Module 2: DSI criterion evaluators` with `Closes #11` (draft until ready). Claude Sonnet 5.5 reviews it automatically against the acceptance criteria above and the shared rules ([`docs/REVIEW.md`](../REVIEW.md)). Done when every Blocking finding is fixed, the verdict is **Ready for human review**, and a person has approved and merged it.

## Depends on
[T-6](T-06-geo-site-context-and-map-layers.md), [T-9](T-09-module-1-coastal-vulnerability.md), [T-10](T-10-module-2-dsi-scoring-core.md)
