# T-17 · Design and interface

**Labels:** `frontend` `design` · **GitHub issue:** [#17](https://github.com/nadiahnajib82/Pesisir-AI/issues/17) · **Index:** [all tickets](README.md)

## Summary
Turn the 10 static mockup screens into the working, designed app.

## Scope
- **Design system:** extract blue/teal/white tokens, typography, status pills (colour + text + icon), DemoBanner, buttons, notices and cards from the mockup into shared components in `components/ui/`
- **Map:** MapLibre GL (client-only), layer toggles from [T-6](T-06-geo-site-context-and-map-layers.md), **national/state overview map of UPZP vulnerability** (brief §6), point picking, polygon draw/edit/clear with an instant preview area, legend
- **Screens wired to the APIs**, replacing hardcoded data: home, vulnerability, suitability, results summary, scorecard, compliance, checklist, `/data` ([T-15](T-15-data-and-methodology-endpoint.md))
- **Search box** ([T-8](T-08-place-and-lot-search.md)) and **upload boundary** ([T-7](T-07-site-boundary-upload.md))
- **Sharing:** copy-link (URL-encoded inputs) and optional save ([T-14](T-14-orchestrator-and-assessment-api.md))
- **Report:** A4 print styles, static map image captured before print, same `AssessmentResult` as the screens, demo banner on every page
- **Languages:** all strings in `messages/en.json` and `messages/ms.json`; engine `Msg` keys rendered through the same catalogues; `[locale]` routing
- **English / Bahasa Melayu switch:**
  - make the existing **EN | BM** toggle in the header (`components/Header.tsx`, currently BM disabled) work on every screen
  - switching keeps the user on the same page and the same assessment, e.g. `/en/results/scorecard` → `/ms/results/scorecard`, without re-running it
  - remember the choice for the next visit (cookie); default from `NEXT_PUBLIC_DEFAULT_LOCALE`
  - the printed A4 report uses the chosen language, including the disclaimer and demo banner
  - set `<html lang="en">` / `lang="ms"` so screen readers pronounce text correctly
  - Bahasa Melayu text reviewed by a native speaker, especially technical terms (setback, coverage, prohibited, etc.)
- **Responsive and accessible:** desktop and mobile, keyboard navigation, never colour alone; `unknown`, `unresolved` and `demo` have distinct styles
- **Tests:**
  - snapshot test that the report and the results page show the same inputs, results, coverage and limitations for one `AssessmentResult` (§12)
  - Playwright — select site → draw polygon → run → view results → open report

## Notes
Can start right after [T-1](T-01-foundations-domain-types-test-setup-ci.md) against the mockup data, switching to real APIs as they land. If needed, split into three: design system · map · screens + report.

## Acceptance criteria
- [ ] Every screen renders live results; no hardcoded demo values remain in components
- [ ] Report/results snapshot test passes
- [ ] Playwright journey passes on the Vercel preview
- [ ] Full Bahasa Melayu and English text, including engine output
- [ ] Switching EN ↔ BM keeps the current page and assessment, is remembered on the next visit, and the printed report follows it

## Review
Work on branch `t17-…`. Before merging, run `/review-ticket 17` in Claude Code: the local Sonnet reviewer checks the work against the acceptance criteria above and the shared rules ([`docs/REVIEW.md`](../REVIEW.md)). Fix every Blocking finding and rerun until the verdict is **Ready for human review**, then open the PR titled `[T-17] Design and interface` with `Closes #17` (`/review-ticket 17 post` adds the review to it). Done when a person has approved and merged it.

## Depends on
[T-1](T-01-foundations-domain-types-test-setup-ci.md) (start) · [T-6](T-06-geo-site-context-and-map-layers.md), [T-7](T-07-site-boundary-upload.md), [T-8](T-08-place-and-lot-search.md), [T-14](T-14-orchestrator-and-assessment-api.md), [T-15](T-15-data-and-methodology-endpoint.md), [T-16](T-16-ai-explanation.md) (wiring)
