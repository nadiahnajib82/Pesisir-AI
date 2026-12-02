# T-13 · Submission checklist and decision matrix

**Labels:** `backend` `engine` · **GitHub issue:** [#13](https://github.com/nadiahnajib82/Pesisir-AI/issues/13) · **Index:** [all tickets](README.md)

## Summary
Turn findings into studies, documents, referrals and actions (§8.6, brief §9–10). Pure engine.

## Scope
- **Checklist** built only from triggered and unresolved rules; each `ChecklistItem` carries trigger, applicability, document/study, agency, source, verification status and its `ruleId`
- Groups: Required (verified rule for this jurisdiction only) · Conditional · To confirm (unresolved / missing data, never "not required")
- **Matrix**: issue types (setback conflict, erosion exposure, ecosystem overlap, land-use incompatibility, geological instability, missing information, verified prohibition) → action → indicative referral, from `data/matrix/`
- Every `MatrixRow` links back to the criteria and/or rules that raised it

## Acceptance criteria
- [ ] No item marked Required without a verified rule
- [ ] Every item and row traces to a rule id or criterion id
- [ ] Demo Site A gives Required 0 · Conditional 4 · To confirm 3, matching the mockup (needs the extra demo rules in [T-5](T-05-demo-seed-data.md))

## Review
Work on branch `t13-…`. Before merging, run `/review-ticket 13` in Claude Code: the local Sonnet reviewer checks the work against the acceptance criteria above and the shared rules ([`docs/REVIEW.md`](../REVIEW.md)). Fix every Blocking finding and rerun until the verdict is **Ready for human review**, then open the PR titled `[T-13] Submission checklist and decision matrix` with `Closes #13` (`/review-ticket 13 post` adds the review to it). Done when a person has approved and merged it.

## Depends on
[T-5](T-05-demo-seed-data.md), [T-11](T-11-module-2-dsi-criterion-evaluators.md), [T-12](T-12-compliance-screening.md)
