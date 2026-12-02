# T-3 · Config layer: methodology, rules and active versions

**Labels:** `backend` `config` · **GitHub issue:** [#3](https://github.com/nadiahnajib82/Pesisir-AI/issues/3) · **Index:** [all tickets](README.md)

## Summary
Load and validate the versioned JSON kept in git, including the pins for dataset versions.

## Scope
- Zod schemas: `CviMethodologySchema`, `DsiConfigSchema`, `RuleSchema`, `MatrixSchema` (§9.2), `ActiveSchema`, `OpenItemsSchema`
- `data/active.json` pins the live version of each config file **and of each dataset id** (see [T-2](T-02-database-setup-neon-postgis.md))
- `data/open-items.json` — the validation register shown on `/data` ([T-15](T-15-data-and-methodology-endpoint.md)), kept in sync with [T-21](T-21-validation-register-methodology-data-and-rules.md)
- Loaders in `lib/config/` that return typed config plus a `VersionRef` (id, version, status)
- Loader errors on negative DSI weights and warns if the full configured set does not total 100
- Every rule must have a source document; every file must carry `status: draft | verified`
- All user-facing config text (criterion names, actions, rule titles) stored as message keys or as `{ en, ms }` pairs
- Config schema tests in `tests/config/` that run every file in `data/` through its schema

## Acceptance criteria
- [ ] A malformed config file fails CI
- [ ] Loaders return the version and status used, ready for `Provenance`
- [ ] No weight, band or threshold is hardcoded anywhere in `lib/`

## Review
Work on branch `t3-…`. Before merging, run `/review-ticket 3` in Claude Code: the local Sonnet reviewer checks the work against the acceptance criteria above and the shared rules ([`docs/REVIEW.md`](../REVIEW.md)). Fix every Blocking finding and rerun until the verdict is **Ready for human review**, then open the PR titled `[T-3] Config layer: methodology, rules and active versions` with `Closes #3` (`/review-ticket 3 post` adds the review to it). Done when a person has approved and merged it.

## Depends on
[T-1](T-01-foundations-domain-types-test-setup-ci.md)
