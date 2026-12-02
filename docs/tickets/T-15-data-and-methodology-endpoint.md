# T-15 · Data & methodology endpoint

**Labels:** `backend` `api` · **GitHub issue:** [#15](https://github.com/nadiahnajib82/Pesisir-AI/issues/15) · **Index:** [all tickets](README.md)

## Summary
Feed the `/data` screen from live data instead of hardcoded rows.

## Scope
- Endpoint returning: every **pinned** dataset (title, custodian, format, version/date, coverage, CRS, licence, status, demo flag) from `datasets`
- Active methodology, DSI and rules versions with status and counts (e.g. "10 rules · 0 verified") from `active.json`
- Open validation items read from `data/open-items.json` ([T-3](T-03-config-layer-methodology-rules-and-active.md)), not hardcoded

## Acceptance criteria
- [ ] `/data` reflects a newly pinned dataset without code changes
- [ ] Missing datasets (geology, sea-level rise in demo) show as not available
- [ ] Editing `open-items.json` changes the page with no code change

## Review
Work on branch `t15-…`. Before merging, run `/review-ticket 15` in Claude Code: the local Sonnet reviewer checks the work against the acceptance criteria above and the shared rules ([`docs/REVIEW.md`](../REVIEW.md)). Fix every Blocking finding and rerun until the verdict is **Ready for human review**, then open the PR titled `[T-15] Data & methodology endpoint` with `Closes #15` (`/review-ticket 15 post` adds the review to it). Done when a person has approved and merged it.

## Depends on
[T-2](T-02-database-setup-neon-postgis.md), [T-3](T-03-config-layer-methodology-rules-and-active.md)
