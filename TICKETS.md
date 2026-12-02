# PesisirAI MVP — Build tickets

20 tickets. References like **T-3** mean ticket 3 in this list; ticket numbers match the GitHub issue numbers (#18 is the tracking issue). Section numbers (§) refer to `ARCHITECTURE.md` unless marked "brief".

**Storage decision assumed:** map layers, admin areas, places/lots and saved assessments live in **Neon (Postgres + PostGIS)**. Methodology and rules (CVI method, DSI criteria and weights, rules, matrix, open items) stay as **versioned JSON in git**, pinned by `data/active.json`. This departs from the brief (§4, §12) and the architecture (P8, ADR-01, ADR-02, ADR-08), so **T-19 must land first** to record the decision and update both documents.

**Shared rules for every ticket**
- Engines (`lib/cvi`, `lib/ncvi`, `lib/suitability`, `lib/compliance`, `lib/checklist`, `lib/matrix`, `lib/assessment`) stay **pure**: no database, network or clock access. Data access happens before them and hands them a `SiteContext`.
- User-facing text produced by engines is a **message key plus values** (`Msg`, defined in T-1), never an English string, so English and Bahasa Melayu both work.
- Read `AGENTS.md` before writing Next.js code: this project uses Next.js 16, whose APIs differ from older versions.
- **Every ticket ends with a review** ([`docs/REVIEW.md`](../REVIEW.md)): one branch and PR per ticket (`t<n>-…`, PR titled `[T-n] …` with `Closes #n`); run `/review-ticket` in Claude Code so the local Sonnet reviewer checks it against the ticket's acceptance criteria and these shared rules; fix every Blocking finding; then a person approves and merges.

**Order:** T-19 and T-1 first → then three parallel streams: interface (T-17) · database and data (T-2 → T-4 → T-5 → T-6, T-7, T-8, T-15) · engines (T-3 → T-10, T-12). T-20 hardens the public routes as they land. T-21 runs alongside everything (non-code).

---

## T-1 · Foundations: domain types, test setup, CI and Vercel

**Labels:** `backend` `foundation`

### Summary
Set up the shared base every other ticket builds on.

### Scope
- Create `types/` with the domain types from §7: `VersionRef`, `Provenance`, `AssessmentInput`, `SiteContext`, `LayerFinding`, `VulnerabilityResult`, `CriterionResult`, `DsiValue`, `DsiResult`, `RuleFinding`, `ComplianceResult`, `AssessmentResult`, `CalcStep`
- **Define the two types §7 uses but never specifies**, from §8.6 and the mockup columns:
  - `ChecklistItem` — id, title (`Msg`), group (`required` / `conditional` / `to_confirm`), trigger, applicability (`Tri`), document/study, agency, source reference, verification status, `ruleId` it came from
  - `MatrixRow` — issue type, potential action (`Msg`), indicative referral, `raisedBy` (criterion ids and/or rule ids)
- **`Msg` type** for translatable engine output: `{ key: string; params?: Record<string, string | number> }`. Used for evidence, limitations, outcome reasons, checklist and matrix text
- `Provenance.datasets` records the **dataset versions** actually used (see T-2)
- `Tri = 'yes' | 'no' | 'unknown'` used throughout; nothing collapses `unknown`
- Add Vitest and a `test` script; set up `tests/unit`, `tests/config`, `tests/reference`, `tests/e2e`
- TypeScript `strict: true`; lint rules forbidding `any`, React imports, and database/network imports in engine folders
- GitHub Actions: `typecheck` → `lint` → `test` → `next build` on every PR
- **Vercel:** link the project, preview deployment per PR, environment variables per environment (`DATABASE_URL`, `AI_PROVIDER_API_KEY`, `NEXT_PUBLIC_DEFAULT_LOCALE`), and connect Neon branch-per-preview once T-2 exists
- Note in `README.md` that contributors read `AGENTS.md` first (Next.js 16)

### Acceptance criteria
- [ ] `npm run typecheck`, `lint`, `test` and `build` all pass in CI on a PR
- [ ] Every PR gets a working Vercel preview URL
- [ ] Types (including `ChecklistItem`, `MatrixRow`, `Msg`) compile and are exported from one entry point
- [ ] A PR that imports React or a database client inside an engine folder fails lint

### Review
Work on branch `t1-…`. Before merging, run `/review-ticket 1` in Claude Code: the local Sonnet reviewer checks the work against the acceptance criteria above and the shared rules ([`docs/REVIEW.md`](../REVIEW.md)). Fix every Blocking finding and rerun until the verdict is **Ready for human review**, then open the PR titled `[T-1] Foundations: domain types, test setup, CI and Vercel` with `Closes #1` (`/review-ticket 1 post` adds the review to it). Done when a person has approved and merged it.

### Depends on
None (T-19 should be agreed in parallel)

---

## T-2 · Database setup: Neon + PostGIS

**Labels:** `backend` `database`

### Summary
Create the Neon database, turn on PostGIS and define the schema for spatial data and saved assessments.

### Scope
- Neon project; enable the `postgis` and `pg_trgm` extensions
- Migrations (Drizzle proposed, with custom PostGIS geometry types) for:
  - `datasets` — id, version, title, custodian, published, coverage, source CRS, scale, licence, limitations, `status` (draft/verified), `is_demo`, plus the fields §8.1 needs to drive overlays:
    - `layer_id` — stable id engines refer to (e.g. `setback-zone`)
    - `overlay_op` — `intersects` / `within` / `distance` / `contains`
    - `used_by` — which CVI parameters, DSI criteria and rule triggers read this layer
    - `attribute_map` — which feature attributes engines read and what they mean
  - `layer_features` — `dataset_id` + `dataset_version`, `geom` (geometry, EPSG:4326), `attributes` jsonb
  - `admin_areas` — states, districts, UPZPs (with published NCVI value and publication reference) and the pilot-area mask, each tied to a dataset version
  - `places` and `lots` — for search (see T-8)
  - `assessments` — id, inputs jsonb (without free-text notes), config versions, dataset versions, result jsonb, `is_demo`, created_at, `expires_at`
- **Active dataset pin:** a dataset version is immutable once imported. `data/active.json` (T-3) also pins the active version of each dataset id, and every query filters by the pinned version. So the same inputs + same pinned versions always read the same features
- GiST spatial indexes on every geometry column
- Database connection helper usable only from server code (route handlers)
- `DATABASE_URL` as a Vercel environment variable, never exposed to the browser
- Neon branch per Vercel preview deployment, seeded with demo data

### Acceptance criteria
- [ ] Migrations run cleanly on a fresh Neon branch
- [ ] Every PR preview gets its own database branch; previews never write to production
- [ ] Importing a new dataset version does not change results until `active.json` is updated
- [ ] No database credentials appear in client bundles

### Review
Work on branch `t2-…`. Before merging, run `/review-ticket 2` in Claude Code: the local Sonnet reviewer checks the work against the acceptance criteria above and the shared rules ([`docs/REVIEW.md`](../REVIEW.md)). Fix every Blocking finding and rerun until the verdict is **Ready for human review**, then open the PR titled `[T-2] Database setup: Neon + PostGIS` with `Closes #2` (`/review-ticket 2 post` adds the review to it). Done when a person has approved and merged it.

### Depends on
T-1, T-19

---

## T-3 · Config layer: methodology, rules and active versions

**Labels:** `backend` `config`

### Summary
Load and validate the versioned JSON kept in git, including the pins for dataset versions.

### Scope
- Zod schemas: `CviMethodologySchema`, `DsiConfigSchema`, `RuleSchema`, `MatrixSchema` (§9.2), `ActiveSchema`, `OpenItemsSchema`
- `data/active.json` pins the live version of each config file **and of each dataset id** (see T-2)
- `data/open-items.json` — the validation register shown on `/data` (T-15), kept in sync with T-21
- Loaders in `lib/config/` that return typed config plus a `VersionRef` (id, version, status)
- Loader errors on negative DSI weights and warns if the full configured set does not total 100
- Every rule must have a source document; every file must carry `status: draft | verified`
- All user-facing config text (criterion names, actions, rule titles) stored as message keys or as `{ en, ms }` pairs
- Config schema tests in `tests/config/` that run every file in `data/` through its schema

### Acceptance criteria
- [ ] A malformed config file fails CI
- [ ] Loaders return the version and status used, ready for `Provenance`
- [ ] No weight, band or threshold is hardcoded anywhere in `lib/`

### Review
Work on branch `t3-…`. Before merging, run `/review-ticket 3` in Claude Code: the local Sonnet reviewer checks the work against the acceptance criteria above and the shared rules ([`docs/REVIEW.md`](../REVIEW.md)). Fix every Blocking finding and rerun until the verdict is **Ready for human review**, then open the PR titled `[T-3] Config layer: methodology, rules and active versions` with `Closes #3` (`/review-ticket 3 post` adds the review to it). Done when a person has approved and merged it.

### Depends on
T-1

---

## T-4 · Data import pipeline

**Labels:** `backend` `data`

### Summary
A repeatable way to bring agency datasets into Neon.

### Scope
- Script(s) that take shapefile, GeoJSON or CSV and load them into `layer_features` / `admin_areas`
- Reproject to EPSG:4326 and record the source CRS (e.g. RSO / Cassini) in the `datasets` row
- Fix or reject invalid geometries, with a report of what was changed
- **Refuse** to import a dataset without a complete `datasets` record, including `layer_id`, `overlay_op`, `used_by` and `attribute_map`
- Each import creates a new immutable dataset version; it never overwrites an old one and does not become live until `active.json` pins it
- Document the steps in `README.md`

### Acceptance criteria
- [ ] Importing a sample shapefile in a projected CRS produces correct EPSG:4326 features
- [ ] Import without complete metadata fails with a clear message
- [ ] Old dataset versions remain queryable after a new import

### Review
Work on branch `t4-…`. Before merging, run `/review-ticket 4` in Claude Code: the local Sonnet reviewer checks the work against the acceptance criteria above and the shared rules ([`docs/REVIEW.md`](../REVIEW.md)). Fix every Blocking finding and rerun until the verdict is **Ready for human review**, then open the PR titled `[T-4] Data import pipeline` with `Closes #4` (`/review-ticket 4 post` adds the review to it). Done when a person has approved and merged it.

### Depends on
T-2, T-3

---

## T-5 · Demo seed data

**Labels:** `backend` `data`

### Summary
Demo data so every feature can be built and tested before real data is authorised.

### Scope
- Demo datasets loaded through T-4, all `is_demo = true`, `status = draft`:
  - pilot-area mask, demo state/district, demo UPZPs with published NCVI values (enough UPZPs to show the overview map in T-6/T-17)
  - erosion, setback zone, land use and zoning, sensitive ecosystems
  - geology and sea-level rise deliberately **missing**, to exercise the `unavailable` path
  - demo place names and demo lots (for T-8)
- Draft config files: `cvi/methodology-0.1.0.json`, `dsi/criteria-0.1.0.json`, `rules/rules-0.1.0.json`, `matrix/issue-actions-0.1.0.json`, matching the mockup's "Demo Site A" scenario
- **Demo rule set must cover every checklist item**, because checklist items come only from rules (§8.6). Besides R-01 to R-05 shown on the compliance screen, add draft rules that trigger (or leave unresolved) the remaining mockup checklist items: drainage and stormwater (drainage outfall), ecological assessment (ecosystem nearby), Development Proposal Report / LCP (planning application), coastal erosion assessment (erosion exposure), geological/geotechnical assessment (geology missing → unresolved). Update the compliance mockup's rule count accordingly
- One-command seed for a fresh Neon branch
- No real place is presented as the pilot location (brief §11)

### Acceptance criteria
- [ ] A fresh preview branch is seeded automatically
- [ ] Demo Site A reproduces the mockup's figures: DSI 56.7%, coverage 78.9%, checklist Required 0 · Conditional 4 · To confirm 3
- [ ] Every checklist item in the demo traces back to a rule id
- [ ] Everything seeded is flagged demo/draft

### Review
Work on branch `t5-…`. Before merging, run `/review-ticket 5` in Claude Code: the local Sonnet reviewer checks the work against the acceptance criteria above and the shared rules ([`docs/REVIEW.md`](../REVIEW.md)). Fix every Blocking finding and rerun until the verdict is **Ready for human review**, then open the PR titled `[T-5] Demo seed data` with `Closes #5` (`/review-ticket 5 post` adds the review to it). Done when a person has approved and merged it.

### Depends on
T-3, T-4

---

## T-6 · Geo: site context and map layers

**Labels:** `backend` `geo`

### Summary
Turn a point or polygon into a `SiteContext` using PostGIS, and serve layers to the map.

### Scope
Split into two parts so engines stay pure (P1):
- **Data access (`lib/geo/queries`, server only):** runs the PostGIS queries against the **pinned** dataset versions and returns plain data
- **Context builder (`lib/geo`, pure):** turns that data into `SiteContext` + `LayerFinding[]`; unit-testable with fixtures and no database

Behaviour:
- **Point input (Module 1):** pilot-area check → UPZP lookup → `SiteContext` with `spatialUnit.scale = 'upzp'`; no polygon needed
- **Polygon input (Module 2):** validation (closed ring, no self-intersection, minimum vertices, single polygon); invalid → explicit error, no assessment
- Area (m² and ha) from PostGIS `geography`; the browser may show an instant preview area while drawing, but the server value is the one used in results and the report
- Pilot-area check → `inSupportedArea: Tri`; outside → coverage limitation, not results
- Overlays per layer using the layer's `overlay_op` from `datasets` (`ST_Intersects`, `ST_DWithin`, etc.)
- Layer not loaded, not pinned or not covering the site → `status: 'unavailable'`, **never** `clear`
- **Layer endpoint** (GeoJSON or vector tiles) for the map's layer toggles, simplified for display
- **Overview layer:** UPZP polygons with published NCVI value and class (when configured) for the national/state overview map (brief §6)

### Acceptance criteria
- [ ] Context builder has unit tests that need no database: valid/invalid polygons, outside-coverage, missing layer → `unavailable`
- [ ] Point-only input returns the UPZP and coverage status
- [ ] Demo Site A returns the setback overlap (0.4 ha) and mangrove distance (180 m) from the mockup
- [ ] Map toggles and the overview map load layers from the endpoint

### Review
Work on branch `t6-…`. Before merging, run `/review-ticket 6` in Claude Code: the local Sonnet reviewer checks the work against the acceptance criteria above and the shared rules ([`docs/REVIEW.md`](../REVIEW.md)). Fix every Blocking finding and rerun until the verdict is **Ready for human review**, then open the PR titled `[T-6] Geo: site context and map layers` with `Closes #6` (`/review-ticket 6 post` adds the review to it). Done when a person has approved and merged it.

### Depends on
T-2, T-3, T-5

---

## T-7 · Site boundary upload

**Labels:** `backend` `geo`

### Summary
Let users upload a site boundary instead of drawing it ("Upload boundary" on the suitability screen).

### Scope
- Accept GeoJSON, KML and zipped shapefile
- **File size cap** that fits within Vercel's request body limit (to confirm against current Vercel limits), plus a vertex limit; reject other file types
- Reproject to EPSG:4326 when the file declares another CRS
- Reject multi-part or multiple features with a clear message
- Pass the result through T-6 validation and return it as the site polygon
- Uploaded files are not stored after processing
- Rate limited (T-20)

### Acceptance criteria
- [ ] Each supported format produces the same polygon for the same boundary
- [ ] Invalid, oversized or multi-part files give a clear, translatable error
- [ ] Uploaded site behaves exactly like a drawn one downstream

### Review
Work on branch `t7-…`. Before merging, run `/review-ticket 7` in Claude Code: the local Sonnet reviewer checks the work against the acceptance criteria above and the shared rules ([`docs/REVIEW.md`](../REVIEW.md)). Fix every Blocking finding and rerun until the verdict is **Ready for human review**, then open the PR titled `[T-7] Site boundary upload` with `Closes #7` (`/review-ticket 7 post` adds the review to it). Done when a person has approved and merged it.

### Depends on
T-6

---

## T-8 · Place and lot search

**Labels:** `backend` `search`

### Summary
"Search place or lot" on the home screen.

### Scope
- Search `places` (place names) and `lots` (lot numbers) in Neon with fuzzy matching (`pg_trgm`)
- Results limited to the pilot area; outside results show the coverage limitation
- A place result returns a point; a lot result returns its boundary, which can be used directly as the site polygon
- Search endpoint with debounce-friendly response times; rate limited (T-20)
- **No paid geocoding service** (principle P8)
- Works on demo lots until real cadastral data is authorised

### Open item
Lot search needs a cadastral (lot boundary) dataset. Likely custodians are the state land offices (PTG) and JUPEM — **to confirm**. Tracked in T-21; brief update in T-19. Place-name search can ship without it.

### Acceptance criteria
- [ ] Typing part of a place name or lot number returns ranked matches
- [ ] Selecting a lot fills the site polygon; selecting a place sets the point

### Review
Work on branch `t8-…`. Before merging, run `/review-ticket 8` in Claude Code: the local Sonnet reviewer checks the work against the acceptance criteria above and the shared rules ([`docs/REVIEW.md`](../REVIEW.md)). Fix every Blocking finding and rerun until the verdict is **Ready for human review**, then open the PR titled `[T-8] Place and lot search` with `Closes #8` (`/review-ticket 8 post` adds the review to it). Done when a person has approved and merged it.

### Depends on
T-2, T-5

---

## T-9 · Module 1: coastal vulnerability

**Labels:** `backend` `engine`

### Summary
Published NCVI lookup and the calculated CVI path (§8.2). Pure engine.

### Scope
- **Published path:** read the UPZP's NCVI from `SiteContext`; `source: 'published'`, UPZP id, publication reference; never presented as a lot-level result
- **Calculated path:** `calcCVIp`, `calcCVIb`, `calcCVIs` reading parameters, scoring tables and formula ids from the methodology config
- Formula registry by id; a formula runs only when config marks it `verified`. `CVIp = sqrt(product(fi) / n)` registered as **draft** until checked against RFZPPN-2. No CVIb, CVIs or combined formula inferred
- Missing parameter → `score: null`, listed in `missing`; component `null` unless the verified method defines partial-input rules
- Five class labels and boundaries from config only; none configured → `classLabel: null` ("unclassified · draft method")
- Contributing factors and limitations returned as `Msg`
- Full `breakdown: CalcStep[]`

### Acceptance criteria
- [ ] Missing parameters stay `null`, never 0
- [ ] UPZP and site scale are always distinguishable in the result
- [ ] No class label without verified boundaries in config
- [ ] `tests/reference/` harness ready for verified CVI/NCVI reference cases

### Review
Work on branch `t9-…`. Before merging, run `/review-ticket 9` in Claude Code: the local Sonnet reviewer checks the work against the acceptance criteria above and the shared rules ([`docs/REVIEW.md`](../REVIEW.md)). Fix every Blocking finding and rerun until the verdict is **Ready for human review**, then open the PR titled `[T-9] Module 1: coastal vulnerability` with `Closes #9` (`/review-ticket 9 post` adds the review to it). Done when a person has approved and merged it.

### Depends on
T-3, T-6

---

## T-10 · Module 2: DSI scoring core

**Labels:** `backend` `engine`

### Summary
The Development Suitability Index and coverage calculation (§8.3, brief §8). Pure engine.

### Scope
- Multipliers: meets 1.0 · conditional 0.5 · does not meet 0.0
- `DSI = 100 × Σ(Wi × Ri) / Σ(Wi)` over scored criteria
- `Coverage = 100 × Σ(Wi scored) / Σ(Wi applicable)`
- Return type: `score` (with `preliminary = coverage < 100`) · `insufficient_information` (scored weight 0) · `no_applicable_criteria`
- `insufficient_information` is never multiplier 0; stays in the coverage denominator
- `not_applicable` excluded from both; `applicability: unknown` counted and flagged separately
- `classLabel` stays `null` until validated bands exist in config
- **DSI reference scenarios** in `tests/reference/` (format ready now; verified cases added when T-21 delivers them)

### Acceptance criteria
- [ ] Unit tests for every rule above, including both zero-denominator cases
- [ ] Mockup scenario: 42.5 ÷ 75 → DSI 56.7%; 75 ÷ 95 → coverage 78.9%
- [ ] Reference-scenario harness runs in CI

### Review
Work on branch `t10-…`. Before merging, run `/review-ticket 10` in Claude Code: the local Sonnet reviewer checks the work against the acceptance criteria above and the shared rules ([`docs/REVIEW.md`](../REVIEW.md)). Fix every Blocking finding and rerun until the verdict is **Ready for human review**, then open the PR titled `[T-10] Module 2: DSI scoring core` with `Closes #10` (`/review-ticket 10 post` adds the review to it). Done when a person has approved and merged it.

### Depends on
T-3

---

## T-11 · Module 2: DSI criterion evaluators

**Labels:** `backend` `engine`

### Summary
Small pure functions, one per criterion, named by evaluator id in the DSI config.

### Scope
- Evaluators in `lib/suitability/evaluators/` mapping `SiteContext` + `VulnerabilityResult` + development inputs → `CriterionOutcome` + evidence (`Msg[]`)
- Criteria from the mockup: coastal vulnerability, coastal setback, land-use compatibility, environmental sensitivity, hazard exposure, biodiversity, development activities, geological stability, aquaculture zone fit
- Unavailable input layer → `insufficient_information`, never `does_not_meet` or `meets`
- Module 2 reuses the Module 1 result; vulnerability is never re-run by the user
- Unknown evaluator id in config → config error

### Acceptance criteria
- [ ] Each evaluator has tests for meets / conditional / does not meet / insufficient information / not applicable
- [ ] Demo Site A produces the 9 rows shown in the mockup scorecard

### Review
Work on branch `t11-…`. Before merging, run `/review-ticket 11` in Claude Code: the local Sonnet reviewer checks the work against the acceptance criteria above and the shared rules ([`docs/REVIEW.md`](../REVIEW.md)). Fix every Blocking finding and rerun until the verdict is **Ready for human review**, then open the PR titled `[T-11] Module 2: DSI criterion evaluators` with `Closes #11` (`/review-ticket 11 post` adds the review to it). Done when a person has approved and merged it.

### Depends on
T-6, T-9, T-10

---

## T-12 · Compliance screening

**Labels:** `backend` `engine`

### Summary
Statutory rule matching and prohibitions (§8.4, brief §9–10). Pure engine.

### Scope
- Rule triggered when jurisdiction, development types and all typed triggers match `SiteContext` / inputs
- Trigger depending on an `unavailable` layer → `unresolved`, not `not_triggered`
- `verifiedProhibition` only when severity `prohibited` **and** `verified` **and** `triggered`
- Draft prohibitions shown as "potential restriction — unverified"
- Engine does not read the DSI; high vulnerability alone never creates a prohibition

### Acceptance criteria
- [ ] Tests: verified prohibition detected; draft prohibition never definitive; missing layer → `unresolved`
- [ ] Demo Site A reproduces R-01 to R-05 results from the mockup, plus the extra demo rules from T-5

### Review
Work on branch `t12-…`. Before merging, run `/review-ticket 12` in Claude Code: the local Sonnet reviewer checks the work against the acceptance criteria above and the shared rules ([`docs/REVIEW.md`](../REVIEW.md)). Fix every Blocking finding and rerun until the verdict is **Ready for human review**, then open the PR titled `[T-12] Compliance screening` with `Closes #12` (`/review-ticket 12 post` adds the review to it). Done when a person has approved and merged it.

### Depends on
T-3, T-6

---

## T-13 · Submission checklist and decision matrix

**Labels:** `backend` `engine`

### Summary
Turn findings into studies, documents, referrals and actions (§8.6, brief §9–10). Pure engine.

### Scope
- **Checklist** built only from triggered and unresolved rules; each `ChecklistItem` carries trigger, applicability, document/study, agency, source, verification status and its `ruleId`
- Groups: Required (verified rule for this jurisdiction only) · Conditional · To confirm (unresolved / missing data, never "not required")
- **Matrix**: issue types (setback conflict, erosion exposure, ecosystem overlap, land-use incompatibility, geological instability, missing information, verified prohibition) → action → indicative referral, from `data/matrix/`
- Every `MatrixRow` links back to the criteria and/or rules that raised it

### Acceptance criteria
- [ ] No item marked Required without a verified rule
- [ ] Every item and row traces to a rule id or criterion id
- [ ] Demo Site A gives Required 0 · Conditional 4 · To confirm 3, matching the mockup (needs the extra demo rules in T-5)

### Review
Work on branch `t13-…`. Before merging, run `/review-ticket 13` in Claude Code: the local Sonnet reviewer checks the work against the acceptance criteria above and the shared rules ([`docs/REVIEW.md`](../REVIEW.md)). Fix every Blocking finding and rerun until the verdict is **Ready for human review**, then open the PR titled `[T-13] Submission checklist and decision matrix` with `Closes #13` (`/review-ticket 13 post` adds the review to it). Done when a person has approved and merged it.

### Depends on
T-5, T-11, T-12

---

## T-14 · Orchestrator and assessment API

**Labels:** `backend` `api`

### Summary
Assemble everything into one `AssessmentResult`, served by an API, with sharing.

### Scope
- `runAssessment()` in `lib/assessment/` (pure; receives `SiteContext` and loaded config)
- Overall outcome by explicit precedence (§8.5): verified prohibition → insufficient information / outside coverage → class from validated mapping → otherwise numeric preliminary DSI with no class
- `Provenance` with every **dataset version**, methodology, DSI and rules version; `isDemo = true` if anything is draft/demo
- Result id = hash of inputs + all pinned versions
- `/api/assess` route handler: load config → T-6 data access → `runAssessment()`
- **Sharing:**
  - Default, as in ADR-08: the shareable link encodes the inputs in the URL; opening it recomputes the result. Nothing is stored
  - Optional "save" writes to `assessments` with an expiry (`expires_at`, retention period to be agreed in T-19; proposed 90 days), size caps, and **without** the free-text notes field
  - Scheduled clean-up deletes expired rows
- Rate limited and size-limited (T-20)
- Results page and report receive the **same** result object

### Acceptance criteria
- [ ] Same inputs + same pinned versions → identical result and id
- [ ] No suitability class appears without a validated mapping
- [ ] A URL-encoded link reproduces the result with no database row
- [ ] Saved results expire and are removed after the retention period

### Review
Work on branch `t14-…`. Before merging, run `/review-ticket 14` in Claude Code: the local Sonnet reviewer checks the work against the acceptance criteria above and the shared rules ([`docs/REVIEW.md`](../REVIEW.md)). Fix every Blocking finding and rerun until the verdict is **Ready for human review**, then open the PR titled `[T-14] Orchestrator and assessment API` with `Closes #14` (`/review-ticket 14 post` adds the review to it). Done when a person has approved and merged it.

### Depends on
T-6, T-9, T-10, T-11, T-12, T-13

---

## T-15 · Data & methodology endpoint

**Labels:** `backend` `api`

### Summary
Feed the `/data` screen from live data instead of hardcoded rows.

### Scope
- Endpoint returning: every **pinned** dataset (title, custodian, format, version/date, coverage, CRS, licence, status, demo flag) from `datasets`
- Active methodology, DSI and rules versions with status and counts (e.g. "10 rules · 0 verified") from `active.json`
- Open validation items read from `data/open-items.json` (T-3), not hardcoded

### Acceptance criteria
- [ ] `/data` reflects a newly pinned dataset without code changes
- [ ] Missing datasets (geology, sea-level rise in demo) show as not available
- [ ] Editing `open-items.json` changes the page with no code change

### Review
Work on branch `t15-…`. Before merging, run `/review-ticket 15` in Claude Code: the local Sonnet reviewer checks the work against the acceptance criteria above and the shared rules ([`docs/REVIEW.md`](../REVIEW.md)). Fix every Blocking finding and rerun until the verdict is **Ready for human review**, then open the PR titled `[T-15] Data & methodology endpoint` with `Closes #15` (`/review-ticket 15 post` adds the review to it). Done when a person has approved and merged it.

### Depends on
T-2, T-3

---

## T-16 · AI explanation

**Labels:** `backend` `ai`

### Summary
Optional plain-language explanation with a deterministic fallback (§10).

### Scope
- `lib/ai/fallback.ts`: template text from the `AssessmentResult`, in English and Bahasa Melayu, complete without AI. **Can start right after T-1** using fixture results
- `lib/ai/prompt.ts`: structured payload of finished results only (no raw layers)
- `/api/explain`: calls the AI provider; key in a Vercel environment variable, server only
- Output check: reject responses containing numbers not in the input payload. **Normalise number formats before comparing** (56.7 / 56,7 / 56.70 / 57%, thousands separators), and allow small counting words; fall back to templates on error, timeout or no key
- Prompt rules: explain only; never calculate, estimate missing data, cite unlisted legislation, add requirements or imply approval
- **The explanation and the fallback text follow the language the user picked** (EN or BM from the header switch, T-17); `/api/explain` receives the locale and asks for that language
- AI text always labelled "AI-generated"; never replaces the scorecard
- Rate limited and with a spend cap (T-20)

### Acceptance criteria
- [ ] App fully works with the endpoint down or no key set
- [ ] A response with an invented number is rejected and replaced by the fallback
- [ ] A Bahasa Melayu response using decimal commas is not wrongly rejected
- [ ] With BM selected, both the AI explanation and the fallback text are in Bahasa Melayu

### Review
Work on branch `t16-…`. Before merging, run `/review-ticket 16` in Claude Code: the local Sonnet reviewer checks the work against the acceptance criteria above and the shared rules ([`docs/REVIEW.md`](../REVIEW.md)). Fix every Blocking finding and rerun until the verdict is **Ready for human review**, then open the PR titled `[T-16] AI explanation` with `Closes #16` (`/review-ticket 16 post` adds the review to it). Done when a person has approved and merged it.

### Depends on
T-1 (fallback templates) · T-14 (route wiring)

---

## T-17 · Design and interface

**Labels:** `frontend` `design`

### Summary
Turn the 10 static mockup screens into the working, designed app.

### Scope
- **Design system:** extract blue/teal/white tokens, typography, status pills (colour + text + icon), DemoBanner, buttons, notices and cards from the mockup into shared components in `components/ui/`
- **Map:** MapLibre GL (client-only), layer toggles from T-6, **national/state overview map of UPZP vulnerability** (brief §6), point picking, polygon draw/edit/clear with an instant preview area, legend
- **Screens wired to the APIs**, replacing hardcoded data: home, vulnerability, suitability, results summary, scorecard, compliance, checklist, `/data` (T-15)
- **Search box** (T-8) and **upload boundary** (T-7)
- **Sharing:** copy-link (URL-encoded inputs) and optional save (T-14)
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

### Notes
Can start right after T-1 against the mockup data, switching to real APIs as they land. If needed, split into three: design system · map · screens + report.

### Acceptance criteria
- [ ] Every screen renders live results; no hardcoded demo values remain in components
- [ ] Report/results snapshot test passes
- [ ] Playwright journey passes on the Vercel preview
- [ ] Full Bahasa Melayu and English text, including engine output
- [ ] Switching EN ↔ BM keeps the current page and assessment, is remembered on the next visit, and the printed report follows it

### Review
Work on branch `t17-…`. Before merging, run `/review-ticket 17` in Claude Code: the local Sonnet reviewer checks the work against the acceptance criteria above and the shared rules ([`docs/REVIEW.md`](../REVIEW.md)). Fix every Blocking finding and rerun until the verdict is **Ready for human review**, then open the PR titled `[T-17] Design and interface` with `Closes #17` (`/review-ticket 17 post` adds the review to it). Done when a person has approved and merged it.

### Depends on
T-1 (start) · T-6, T-7, T-8, T-14, T-15, T-16 (wiring)

---

## T-19 · Decision record: Neon, server-side engines and sharing — update brief and architecture

**Labels:** `docs` `foundation`

### Summary
The tickets move from the documented static, browser-only design to Neon + PostGIS with server-side engines. The brief defers "a complex spatial database" (brief §4) and says to avoid databases "unless a demonstrated MVP need requires them" (brief §12), and the architecture says the brief wins. This ticket records the need and brings both documents in line **before** T-2 starts.

### Scope
- Write the decision record: the demonstrated MVP need (layer size, lot search, saved assessments, data that should not ship to every browser), cost (Neon plan), and what stays static (methodology and rules in git)
- **`PROJECT_BRIEF.md`:** §4 (database no longer deferred, scoped to the MVP), §11 (add cadastral/lot dataset), §12 (data layer: Neon + PostGIS, Turf.js only for in-browser previews), §17 (add cadastral data to the register)
- **`ARCHITECTURE.md`:**
  - P1 clarified (engines pure; data access separate), P8 updated
  - ADR-01 (engines run on the server), ADR-02 (layers in Neon, config in git), ADR-08 (URL sharing kept; optional saved results with retention); add ADRs for active dataset pins and rate limiting
  - §2 system diagram, §3 tech stack (Neon, PostGIS, Drizzle), §5 repo structure (`lib/geo/queries`, `data/open-items.json`), §6.2 where it runs, §9 (dataset metadata fields, active dataset pins), §11.1 screens (add `/data`) and app state, §13 deployment and env vars
- Agree the retention period for saved assessments (proposed 90 days)

### Acceptance criteria
- [ ] Brief and architecture no longer contradict the tickets
- [ ] Decision record merged before T-2 work is merged

### Review
Work on branch `t19-…`. Before merging, run `/review-ticket 19` in Claude Code: the local Sonnet reviewer checks the work against the acceptance criteria above and the shared rules ([`docs/REVIEW.md`](../REVIEW.md)). Fix every Blocking finding and rerun until the verdict is **Ready for human review**, then open the PR titled `[T-19] Decision record: Neon, server-side engines and sharing — update brief and architecture` with `Closes #19` (`/review-ticket 19 post` adds the review to it). Done when a person has approved and merged it.

### Depends on
None

---

## T-20 · Public API protection, limits and monitoring

**Labels:** `backend` `security`

### Summary
The site is public with no login, and `/api/assess`, upload, search and `/api/explain` all hit the database or a paid AI provider. Protect them.

### Scope
- Rate limiting per IP on every API route (Vercel firewall rules or middleware; choose one in T-19)
- Request size limits: polygon vertex count, upload size (T-7), search query length, notes length
- Input validation with Zod on every route; reject unknown fields
- AI spend protection: per-IP limit, daily cap, short timeout, fallback text when the cap is hit
- Database protection: query timeouts, connection pooling suitable for serverless
- Error monitoring and basic logs for routes (no personal data or full polygons in logs)
- Security headers (CSP suitable for MapLibre tiles)

### Acceptance criteria
- [ ] Exceeding the rate limit returns a clear, translatable error and does not touch the database or AI provider
- [ ] AI spend cannot exceed the configured daily cap
- [ ] Route errors are visible in monitoring

### Review
Work on branch `t20-…`. Before merging, run `/review-ticket 20` in Claude Code: the local Sonnet reviewer checks the work against the acceptance criteria above and the shared rules ([`docs/REVIEW.md`](../REVIEW.md)). Fix every Blocking finding and rerun until the verdict is **Ready for human review**, then open the PR titled `[T-20] Public API protection, limits and monitoring` with `Closes #20` (`/review-ticket 20 post` adds the review to it). Done when a person has approved and merged it.

### Depends on
T-1; applies to T-7, T-8, T-14, T-16 as they land

---

## T-21 · Validation register: methodology, data and rules (non-code)

**Labels:** `validation`

### Summary
Track the decisions only PLANMalaysia and the technical agencies can make. Results stay labelled "demo" until these are resolved (brief §15 phase 6, §17).

### Items
- [ ] Official CVI/NCVI equations, parameter scores and 5-class boundaries (RFZPPN-2) → `data/cvi/`
- [ ] DSI criteria, weights, numeric bands and minimum coverage policy → `data/dsi/`
- [ ] Pilot geography and authorised datasets, with licence, coverage and limitations → `datasets` + `active.json`
- [ ] Jurisdictional rules, statutory restrictions and local OSC checklists → `data/rules/`
- [ ] Cadastral (lot boundary) dataset for lot search; custodian to confirm (PTG / JUPEM) → T-8
- [ ] Representative reference scenarios (CVI/NCVI and DSI) and named technical reviewers → `tests/reference/`

### For each item
Owner, agency contact, target date, and the config file or dataset that will hold the answer. Keep `data/open-items.json` (T-3) in sync so `/data` shows the current state.

### Acceptance criteria
- [ ] Every item has an owner and target date
- [ ] Each resolved item lands as a new verified config or dataset version

### Depends on
None
