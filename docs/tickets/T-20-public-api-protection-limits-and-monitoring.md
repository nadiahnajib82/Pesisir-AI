# T-20 · Public API protection, limits and monitoring

**Labels:** `backend` `security` · **GitHub issue:** [#20](https://github.com/nadiahnajib82/Pesisir-AI/issues/20) · **Index:** [all tickets](README.md)

## Summary
The site is public with no login, and `/api/assess`, upload, search and `/api/explain` all hit the database or a paid AI provider. Protect them.

## Scope
- Rate limiting per IP on every API route (Vercel firewall rules or middleware; choose one in [T-19](T-19-decision-record-neon-server-side-engines.md))
- Request size limits: polygon vertex count, upload size ([T-7](T-07-site-boundary-upload.md)), search query length, notes length
- Input validation with Zod on every route; reject unknown fields
- AI spend protection: per-IP limit, daily cap, short timeout, fallback text when the cap is hit
- Database protection: query timeouts, connection pooling suitable for serverless
- Error monitoring and basic logs for routes (no personal data or full polygons in logs)
- Security headers (CSP suitable for MapLibre tiles)

## Acceptance criteria
- [ ] Exceeding the rate limit returns a clear, translatable error and does not touch the database or AI provider
- [ ] AI spend cannot exceed the configured daily cap
- [ ] Route errors are visible in monitoring

## Review
Work on branch `t20-…`. Before merging, run `/review-ticket 20` in Claude Code: the local Sonnet reviewer checks the work against the acceptance criteria above and the shared rules ([`docs/REVIEW.md`](../REVIEW.md)). Fix every Blocking finding and rerun until the verdict is **Ready for human review**, then open the PR titled `[T-20] Public API protection, limits and monitoring` with `Closes #20` (`/review-ticket 20 post` adds the review to it). Done when a person has approved and merged it.

## Depends on
[T-1](T-01-foundations-domain-types-test-setup-ci.md); applies to [T-7](T-07-site-boundary-upload.md), [T-8](T-08-place-and-lot-search.md), [T-14](T-14-orchestrator-and-assessment-api.md), [T-16](T-16-ai-explanation.md) as they land
