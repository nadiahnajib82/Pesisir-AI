# T-14 · Orchestrator and assessment API

**Labels:** `backend` `api` · **GitHub issue:** [#14](https://github.com/nadiahnajib82/Pesisir-AI/issues/14) · **Index:** [all tickets](README.md)

## Summary
Assemble everything into one `AssessmentResult`, served by an API, with sharing.

## Scope
- `runAssessment()` in `lib/assessment/` (pure; receives `SiteContext` and loaded config)
- Overall outcome by explicit precedence (§8.5): verified prohibition → insufficient information / outside coverage → class from validated mapping → otherwise numeric preliminary DSI with no class
- `Provenance` with every **dataset version**, methodology, DSI and rules version; `isDemo = true` if anything is draft/demo
- Result id = hash of inputs + all pinned versions
- `/api/assess` route handler: load config → [T-6](T-06-geo-site-context-and-map-layers.md) data access → `runAssessment()`
- **Sharing:**
  - Default, as in ADR-08: the shareable link encodes the inputs in the URL; opening it recomputes the result. Nothing is stored
  - Optional "save" writes to `assessments` with an expiry (`expires_at`, retention period to be agreed in [T-19](T-19-decision-record-neon-server-side-engines.md); proposed 90 days), size caps, and **without** the free-text notes field
  - Scheduled clean-up deletes expired rows
- Rate limited and size-limited ([T-20](T-20-public-api-protection-limits-and-monitoring.md))
- Results page and report receive the **same** result object

## Acceptance criteria
- [ ] Same inputs + same pinned versions → identical result and id
- [ ] No suitability class appears without a validated mapping
- [ ] A URL-encoded link reproduces the result with no database row
- [ ] Saved results expire and are removed after the retention period

## Review
Work on branch `t14-…`. Before merging, run `/review-ticket 14` in Claude Code: the local Sonnet reviewer checks the work against the acceptance criteria above and the shared rules ([`docs/REVIEW.md`](../REVIEW.md)). Fix every Blocking finding and rerun until the verdict is **Ready for human review**, then open the PR titled `[T-14] Orchestrator and assessment API` with `Closes #14` (`/review-ticket 14 post` adds the review to it). Done when a person has approved and merged it.

## Depends on
[T-6](T-06-geo-site-context-and-map-layers.md), [T-9](T-09-module-1-coastal-vulnerability.md), [T-10](T-10-module-2-dsi-scoring-core.md), [T-11](T-11-module-2-dsi-criterion-evaluators.md), [T-12](T-12-compliance-screening.md), [T-13](T-13-submission-checklist-and-decision-matrix.md)
