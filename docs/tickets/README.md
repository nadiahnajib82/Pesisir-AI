# PesisirAI MVP — Build tickets

20 tickets. References like **[T-3](T-03-config-layer-methodology-rules-and-active.md)** mean ticket 3 in this list; ticket numbers match the GitHub issue numbers ([#18](https://github.com/nadiahnajib82/Pesisir-AI/issues/18) is the tracking issue). Section numbers (§) refer to `ARCHITECTURE.md` unless marked "brief".

**Storage decision assumed:** map layers, admin areas, places/lots and saved assessments live in **Neon (Postgres + PostGIS)**. Methodology and rules (CVI method, DSI criteria and weights, rules, matrix, open items) stay as **versioned JSON in git**, pinned by `data/active.json`. This departs from the brief (§4, §12) and the architecture (P8, ADR-01, ADR-02, ADR-08), so **[T-19](T-19-decision-record-neon-server-side-engines.md) must land first** to record the decision and update both documents.

**Shared rules for every ticket**
- Engines (`lib/cvi`, `lib/ncvi`, `lib/suitability`, `lib/compliance`, `lib/checklist`, `lib/matrix`, `lib/assessment`) stay **pure**: no database, network or clock access. Data access happens before them and hands them a `SiteContext`.
- User-facing text produced by engines is a **message key plus values** (`Msg`, defined in [T-1](T-01-foundations-domain-types-test-setup-ci.md)), never an English string, so English and Bahasa Melayu both work.
- Read `AGENTS.md` before writing Next.js code: this project uses Next.js 16, whose APIs differ from older versions.
- **Every ticket ends with a review** ([`docs/REVIEW.md`](../REVIEW.md)): one branch and PR per ticket (`t<n>-…`, PR titled `[T-n] …` with `Closes #n`); run `/review-ticket` in Claude Code so the local Sonnet reviewer checks it against the ticket's acceptance criteria and these shared rules; fix every Blocking finding; then a person approves and merges.

**Order:** [T-19](T-19-decision-record-neon-server-side-engines.md) and [T-1](T-01-foundations-domain-types-test-setup-ci.md) first → then three parallel streams: interface ([T-17](T-17-design-and-interface.md)) · database and data ([T-2](T-02-database-setup-neon-postgis.md) → [T-4](T-04-data-import-pipeline.md) → [T-5](T-05-demo-seed-data.md) → [T-6](T-06-geo-site-context-and-map-layers.md), [T-7](T-07-site-boundary-upload.md), [T-8](T-08-place-and-lot-search.md), [T-15](T-15-data-and-methodology-endpoint.md)) · engines ([T-3](T-03-config-layer-methodology-rules-and-active.md) → [T-10](T-10-module-2-dsi-scoring-core.md), [T-12](T-12-compliance-screening.md)). [T-20](T-20-public-api-protection-limits-and-monitoring.md) hardens the public routes as they land. [T-21](T-21-validation-register-methodology-data-and-rules.md) runs alongside everything (non-code).

## Tickets

| # | Ticket | Labels | Depends on |
|---|---|---|---|
| T-1 | [Foundations: domain types, test setup, CI and Vercel](T-01-foundations-domain-types-test-setup-ci.md) | `backend` `foundation` | None ([T-19](T-19-decision-record-neon-server-side-engines.md) should be agreed in parallel) |
| T-2 | [Database setup: Neon + PostGIS](T-02-database-setup-neon-postgis.md) | `backend` `database` | [T-1](T-01-foundations-domain-types-test-setup-ci.md), [T-19](T-19-decision-record-neon-server-side-engines.md) |
| T-3 | [Config layer: methodology, rules and active versions](T-03-config-layer-methodology-rules-and-active.md) | `backend` `config` | [T-1](T-01-foundations-domain-types-test-setup-ci.md) |
| T-4 | [Data import pipeline](T-04-data-import-pipeline.md) | `backend` `data` | [T-2](T-02-database-setup-neon-postgis.md), [T-3](T-03-config-layer-methodology-rules-and-active.md) |
| T-5 | [Demo seed data](T-05-demo-seed-data.md) | `backend` `data` | [T-3](T-03-config-layer-methodology-rules-and-active.md), [T-4](T-04-data-import-pipeline.md) |
| T-6 | [Geo: site context and map layers](T-06-geo-site-context-and-map-layers.md) | `backend` `geo` | [T-2](T-02-database-setup-neon-postgis.md), [T-3](T-03-config-layer-methodology-rules-and-active.md), [T-5](T-05-demo-seed-data.md) |
| T-7 | [Site boundary upload](T-07-site-boundary-upload.md) | `backend` `geo` | [T-6](T-06-geo-site-context-and-map-layers.md) |
| T-8 | [Place and lot search](T-08-place-and-lot-search.md) | `backend` `search` | [T-2](T-02-database-setup-neon-postgis.md), [T-5](T-05-demo-seed-data.md) |
| T-9 | [Module 1: coastal vulnerability](T-09-module-1-coastal-vulnerability.md) | `backend` `engine` | [T-3](T-03-config-layer-methodology-rules-and-active.md), [T-6](T-06-geo-site-context-and-map-layers.md) |
| T-10 | [Module 2: DSI scoring core](T-10-module-2-dsi-scoring-core.md) | `backend` `engine` | [T-3](T-03-config-layer-methodology-rules-and-active.md) |
| T-11 | [Module 2: DSI criterion evaluators](T-11-module-2-dsi-criterion-evaluators.md) | `backend` `engine` | [T-6](T-06-geo-site-context-and-map-layers.md), [T-9](T-09-module-1-coastal-vulnerability.md), [T-10](T-10-module-2-dsi-scoring-core.md) |
| T-12 | [Compliance screening](T-12-compliance-screening.md) | `backend` `engine` | [T-3](T-03-config-layer-methodology-rules-and-active.md), [T-6](T-06-geo-site-context-and-map-layers.md) |
| T-13 | [Submission checklist and decision matrix](T-13-submission-checklist-and-decision-matrix.md) | `backend` `engine` | [T-5](T-05-demo-seed-data.md), [T-11](T-11-module-2-dsi-criterion-evaluators.md), [T-12](T-12-compliance-screening.md) |
| T-14 | [Orchestrator and assessment API](T-14-orchestrator-and-assessment-api.md) | `backend` `api` | [T-6](T-06-geo-site-context-and-map-layers.md), [T-9](T-09-module-1-coastal-vulnerability.md), [T-10](T-10-module-2-dsi-scoring-core.md), [T-11](T-11-module-2-dsi-criterion-evaluators.md), [T-12](T-12-compliance-screening.md), [T-13](T-13-submission-checklist-and-decision-matrix.md) |
| T-15 | [Data & methodology endpoint](T-15-data-and-methodology-endpoint.md) | `backend` `api` | [T-2](T-02-database-setup-neon-postgis.md), [T-3](T-03-config-layer-methodology-rules-and-active.md) |
| T-16 | [AI explanation](T-16-ai-explanation.md) | `backend` `ai` | [T-1](T-01-foundations-domain-types-test-setup-ci.md) (fallback templates) · [T-14](T-14-orchestrator-and-assessment-api.md) (route wiring) |
| T-17 | [Design and interface](T-17-design-and-interface.md) | `frontend` `design` | [T-1](T-01-foundations-domain-types-test-setup-ci.md) (start) · [T-6](T-06-geo-site-context-and-map-layers.md), [T-7](T-07-site-boundary-upload.md), [T-8](T-08-place-and-lot-search.md), [T-14](T-14-orchestrator-and-assessment-api.md), [T-15](T-15-data-and-methodology-endpoint.md), [T-16](T-16-ai-explanation.md) (wiring) |
| T-19 | [Decision record: Neon, server-side engines and sharing — update brief and architecture](T-19-decision-record-neon-server-side-engines.md) | `docs` `foundation` | None |
| T-20 | [Public API protection, limits and monitoring](T-20-public-api-protection-limits-and-monitoring.md) | `backend` `security` | [T-1](T-01-foundations-domain-types-test-setup-ci.md); applies to [T-7](T-07-site-boundary-upload.md), [T-8](T-08-place-and-lot-search.md), [T-14](T-14-orchestrator-and-assessment-api.md), [T-16](T-16-ai-explanation.md) as they land |
| T-21 | [Validation register: methodology, data and rules (non-code)](T-21-validation-register-methodology-data-and-rules.md) | `validation` | None |

Section numbers (§) refer to [`ARCHITECTURE.md`](../../ARCHITECTURE.md) unless marked "brief" ([`PROJECT_BRIEF.md`](../../PROJECT_BRIEF.md)).
