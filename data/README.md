# data/ — versioned methodology and rules

Methodology, criteria, rules and the decision matrix live here as JSON, never in code
(ARCHITECTURE.md §9). Spatial layers live in Neon (T-2); this folder only pins their versions.

| File | Holds | Checked by |
|---|---|---|
| `active.json` | Which version of each file below is live, and the live version of each dataset id | `ActiveSchema` |
| `cvi/methodology-<v>.json` | CVI/NCVI parameters, scoring tables, formula ids, 5 classes | `CviMethodologySchema` |
| `dsi/criteria-<v>.json` | DSI criteria, weights, optional bands | `DsiConfigSchema` |
| `rules/rules-<v>.json` | Planning rules, each with its source document | `RuleSetSchema` / `RuleSchema` |
| `matrix/issue-actions-<v>.json` | Issue → action → referral | `MatrixSchema` |
| `open-items.json` | Validation register shown on `/data` (keep in step with T-21) | `OpenItemsSchema` |

Schemas are in `lib/config/schemas.ts`. `npm test` runs every file here through its schema,
so a malformed file fails CI.

## Rules for every file

- `status` is `draft` or `verified`. Draft files label every result as demo.
- Wording people see is given in both languages: `{ "en": "…", "ms": "…" }`.
- Every rule names its source document and version.
- DSI weights must not be negative; the loader warns if they do not total 100.

## Changing a methodology

1. Copy the current file to a new version, e.g. `dsi/criteria-0.2.0.json`, and set `"version"` to match the file name.
2. Edit the copy. Old versions stay so past results can be reproduced.
3. Add one import line for it in `lib/config/files.ts`.
4. Point `active.json` at the new version.
5. Open a pull request; CI checks the file.

The `0.0.0` files are empty placeholders: nothing has been agreed yet (brief §17).
