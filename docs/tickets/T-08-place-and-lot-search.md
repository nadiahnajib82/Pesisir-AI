# T-8 · Place and lot search

**Labels:** `backend` `search` · **GitHub issue:** [#8](https://github.com/nadiahnajib82/Pesisir-AI/issues/8) · **Index:** [all tickets](README.md)

## Summary
"Search place or lot" on the home screen.

## Scope
- Search `places` (place names) and `lots` (lot numbers) in Neon with fuzzy matching (`pg_trgm`)
- Results limited to the pilot area; outside results show the coverage limitation
- A place result returns a point; a lot result returns its boundary, which can be used directly as the site polygon
- Search endpoint with debounce-friendly response times; rate limited ([T-20](T-20-public-api-protection-limits-and-monitoring.md))
- **No paid geocoding service** (principle P8)
- Works on demo lots until real cadastral data is authorised

## Open item
Lot search needs a cadastral (lot boundary) dataset. Likely custodians are the state land offices (PTG) and JUPEM — **to confirm**. Tracked in [T-21](T-21-validation-register-methodology-data-and-rules.md); brief update in [T-19](T-19-decision-record-neon-server-side-engines.md). Place-name search can ship without it.

## Acceptance criteria
- [ ] Typing part of a place name or lot number returns ranked matches
- [ ] Selecting a lot fills the site polygon; selecting a place sets the point

## Review
Work on branch `t8-…`. Before merging, run `/review-ticket 8` in Claude Code: the local Sonnet reviewer checks the work against the acceptance criteria above and the shared rules ([`docs/REVIEW.md`](../REVIEW.md)). Fix every Blocking finding and rerun until the verdict is **Ready for human review**, then open the PR titled `[T-8] Place and lot search` with `Closes #8` (`/review-ticket 8 post` adds the review to it). Done when a person has approved and merged it.

## Depends on
[T-2](T-02-database-setup-neon-postgis.md), [T-5](T-05-demo-seed-data.md)
