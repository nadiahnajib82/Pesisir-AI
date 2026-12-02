<!-- Title: [T-n] <ticket title>   ·   Review process: docs/REVIEW.md -->

Closes #

**Ticket:** `docs/tickets/T-??-….md`

## What this PR does

<!-- Two or three sentences. If it delivers only part of the ticket, say which part. -->

## Acceptance criteria

<!-- Copy the ticket's acceptance criteria here and tick the ones this PR meets. -->

- [ ]

## Shared rules

- [ ] Engines stay pure (no database, network, clock or React in engine folders)
- [ ] Unknown / unavailable data stays unknown, never a pass or a zero
- [ ] No hardcoded weights, bands, thresholds or formulas
- [ ] User-facing text uses `Msg` keys / `messages/en.json` + `messages/ms.json`
- [ ] Demo and draft inputs stay labelled
- [ ] No secrets in code, logs or client bundles

## Sonnet review

- [ ] Ran `/review-ticket` in Claude Code on the latest commit
- [ ] Verdict: **Ready for human review** (or Blocking findings disputed below)
- [ ] Review posted to this PR (`/review-ticket <n> post`)

## Tests

<!-- What you added, and how to run them. -->

## Notes for the reviewer

<!-- Anything out of scope, follow-ups, or decisions taken. -->
