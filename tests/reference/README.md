# Reference scenarios

Worked cases checked against an independent source. They run with `npm test`, so CI fails if the engine drifts from them. Verified cases come from the validation register (T-21).

## DSI (T-10)

| Folder | What goes in it |
|---|---|
| `dsi/verified/` | Verified cases from T-21. Empty until they are delivered. |
| `dsi/examples/` | Unverified examples that only prove the harness runs (the illustrative mockup scorecard). Never cite these as results. |

Each case is one JSON file, checked against the schema in [`dsi/scenario.ts`](dsi/scenario.ts) and run by [`dsi.reference.test.ts`](dsi.reference.test.ts). A case holds:

- `id`, `title`, `status` (`verified` or `example`)
- `source` (document and section the figures come from), `reviewer` and `reviewedOn`: all three are required when `status` is `verified`
- `criteria` and `bands`: the DSI configuration the case was worked out with, in the same shape as `data/dsi/criteria-<v>.json`
- `evaluations`: each criterion's applicability (`yes` / `no` / `unknown`) and outcome
- `expected.value`: `score` with `dsiPct`, `coveragePct` and `preliminary`, or `insufficient_information`, or `no_applicable_criteria`
- `expected.decimals` (default 1): how far the published figures are rounded; the engine must agree to within half a step
- optional `expected.counts` and `expected.classOutcome` (`null` = no class)

To add a verified case, copy `dsi/examples/mockup-scorecard.json` into `dsi/verified/`, set `status` to `verified`, fill in the source, reviewer and date, and replace the criteria, outcomes and expected figures with the checked ones.

## CVI / NCVI (T-9)

Added by T-9 in the same way.
