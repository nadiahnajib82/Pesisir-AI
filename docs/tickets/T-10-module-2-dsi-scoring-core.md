# T-10 · Module 2: DSI scoring core

**Labels:** `backend` `engine` · **GitHub issue:** [#10](https://github.com/nadiahnajib82/Pesisir-AI/issues/10) · **Index:** [all tickets](README.md)

## Summary
The Development Suitability Index and coverage calculation (§8.3, brief §8). Pure engine.

## Scope
- Multipliers: meets 1.0 · conditional 0.5 · does not meet 0.0
- `DSI = 100 × Σ(Wi × Ri) / Σ(Wi)` over scored criteria
- `Coverage = 100 × Σ(Wi scored) / Σ(Wi applicable)`
- Return type: `score` (with `preliminary = coverage < 100`) · `insufficient_information` (scored weight 0) · `no_applicable_criteria`
- `insufficient_information` is never multiplier 0; stays in the coverage denominator
- `not_applicable` excluded from both; `applicability: unknown` counted and flagged separately
- `classLabel` stays `null` until validated bands exist in config
- **DSI reference scenarios** in `tests/reference/` (format ready now; verified cases added when [T-21](T-21-validation-register-methodology-data-and-rules.md) delivers them)

## Acceptance criteria
- [ ] Unit tests for every rule above, including both zero-denominator cases
- [ ] Mockup scenario: 42.5 ÷ 75 → DSI 56.7%; 75 ÷ 95 → coverage 78.9%
- [ ] Reference-scenario harness runs in CI

## Review
Work on branch `t10-…`. Before merging, run `/review-ticket 10` in Claude Code: the local Sonnet reviewer checks the work against the acceptance criteria above and the shared rules ([`docs/REVIEW.md`](../REVIEW.md)). Fix every Blocking finding and rerun until the verdict is **Ready for human review**, then open the PR titled `[T-10] Module 2: DSI scoring core` with `Closes #10` (`/review-ticket 10 post` adds the review to it). Done when a person has approved and merged it.

## Depends on
[T-3](T-03-config-layer-methodology-rules-and-active.md)
