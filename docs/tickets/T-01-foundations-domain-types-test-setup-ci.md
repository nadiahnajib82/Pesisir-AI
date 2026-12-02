# T-1 · Foundations: domain types, test setup, CI and Vercel

**Labels:** `backend` `foundation` · **GitHub issue:** [#1](https://github.com/nadiahnajib82/Pesisir-AI/issues/1) · **Index:** [all tickets](README.md)

## Summary
Set up the shared base every other ticket builds on.

## Scope
- Create `types/` with the domain types from §7: `VersionRef`, `Provenance`, `AssessmentInput`, `SiteContext`, `LayerFinding`, `VulnerabilityResult`, `CriterionResult`, `DsiValue`, `DsiResult`, `RuleFinding`, `ComplianceResult`, `AssessmentResult`, `CalcStep`
- **Define the two types §7 uses but never specifies**, from §8.6 and the mockup columns:
  - `ChecklistItem` — id, title (`Msg`), group (`required` / `conditional` / `to_confirm`), trigger, applicability (`Tri`), document/study, agency, source reference, verification status, `ruleId` it came from
  - `MatrixRow` — issue type, potential action (`Msg`), indicative referral, `raisedBy` (criterion ids and/or rule ids)
- **`Msg` type** for translatable engine output: `{ key: string; params?: Record<string, string | number> }`. Used for evidence, limitations, outcome reasons, checklist and matrix text
- `Provenance.datasets` records the **dataset versions** actually used (see [T-2](T-02-database-setup-neon-postgis.md))
- `Tri = 'yes' | 'no' | 'unknown'` used throughout; nothing collapses `unknown`
- Add Vitest and a `test` script; set up `tests/unit`, `tests/config`, `tests/reference`, `tests/e2e`
- TypeScript `strict: true`; lint rules forbidding `any`, React imports, and database/network imports in engine folders
- GitHub Actions: `typecheck` → `lint` → `test` → `next build` on every PR
- **Vercel:** link the project, preview deployment per PR, environment variables per environment (`DATABASE_URL`, `AI_PROVIDER_API_KEY`, `NEXT_PUBLIC_DEFAULT_LOCALE`), and connect Neon branch-per-preview once [T-2](T-02-database-setup-neon-postgis.md) exists
- Note in `README.md` that contributors read `AGENTS.md` first (Next.js 16)

## Acceptance criteria
- [ ] `npm run typecheck`, `lint`, `test` and `build` all pass in CI on a PR
- [ ] Every PR gets a working Vercel preview URL
- [ ] Types (including `ChecklistItem`, `MatrixRow`, `Msg`) compile and are exported from one entry point
- [ ] A PR that imports React or a database client inside an engine folder fails lint

## Review
Work on branch `t1-…`. Before merging, run `/review-ticket 1` in Claude Code: the local Sonnet reviewer checks the work against the acceptance criteria above and the shared rules ([`docs/REVIEW.md`](../REVIEW.md)). Fix every Blocking finding and rerun until the verdict is **Ready for human review**, then open the PR titled `[T-1] Foundations: domain types, test setup, CI and Vercel` with `Closes #1` (`/review-ticket 1 post` adds the review to it). Done when a person has approved and merged it.

## Depends on
None ([T-19](T-19-decision-record-neon-server-side-engines.md) should be agreed in parallel)
