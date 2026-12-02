# T-16 · AI explanation

**Labels:** `backend` `ai` · **GitHub issue:** [#16](https://github.com/nadiahnajib82/Pesisir-AI/issues/16) · **Index:** [all tickets](README.md)

## Summary
Optional plain-language explanation with a deterministic fallback (§10).

## Scope
- `lib/ai/fallback.ts`: template text from the `AssessmentResult`, in English and Bahasa Melayu, complete without AI. **Can start right after [T-1](T-01-foundations-domain-types-test-setup-ci.md)** using fixture results
- `lib/ai/prompt.ts`: structured payload of finished results only (no raw layers)
- `/api/explain`: calls the AI provider; key in a Vercel environment variable, server only
- Output check: reject responses containing numbers not in the input payload. **Normalise number formats before comparing** (56.7 / 56,7 / 56.70 / 57%, thousands separators), and allow small counting words; fall back to templates on error, timeout or no key
- Prompt rules: explain only; never calculate, estimate missing data, cite unlisted legislation, add requirements or imply approval
- **The explanation and the fallback text follow the language the user picked** (EN or BM from the header switch, [T-17](T-17-design-and-interface.md)); `/api/explain` receives the locale and asks for that language
- AI text always labelled "AI-generated"; never replaces the scorecard
- Rate limited and with a spend cap ([T-20](T-20-public-api-protection-limits-and-monitoring.md))

## Acceptance criteria
- [ ] App fully works with the endpoint down or no key set
- [ ] A response with an invented number is rejected and replaced by the fallback
- [ ] A Bahasa Melayu response using decimal commas is not wrongly rejected
- [ ] With BM selected, both the AI explanation and the fallback text are in Bahasa Melayu

## Review
Work on branch `t16-…`. Before merging, run `/review-ticket 16` in Claude Code: the local Sonnet reviewer checks the work against the acceptance criteria above and the shared rules ([`docs/REVIEW.md`](../REVIEW.md)). Fix every Blocking finding and rerun until the verdict is **Ready for human review**, then open the PR titled `[T-16] AI explanation` with `Closes #16` (`/review-ticket 16 post` adds the review to it). Done when a person has approved and merged it.

## Depends on
[T-1](T-01-foundations-domain-types-test-setup-ci.md) (fallback templates) · [T-14](T-14-orchestrator-and-assessment-api.md) (route wiring)
