# PesisirAI — Architecture

**Plan Smart. Protect Better.**
**Status:** Draft v0.2 — 2 December 2026 · **Scope:** MVP · **Companion to:** [`PROJECT_BRIEF.md`](PROJECT_BRIEF.md)

v0.2 moves map layers and saved assessments into Neon Postgres + PostGIS and runs the engines on the server. The reasons, the cost and what stays in git are in [decision 0001](docs/decisions/0001-neon-server-side-engines.md).

This document describes how the PesisirAI MVP is built: its layers, modules, data model, assessment pipeline and the rules that keep its results traceable. It implements the brief; where the two disagree, the brief wins and this file is updated.

> **Validation notice.** CVI/NCVI formulas, DSI weights, classification thresholds, datasets and planning rules are **not yet validated** (brief §17). This architecture defines *where* those values live and *how* they flow, never *what* they are. No numeric weight, band or threshold appears in code; all such values come from versioned configuration marked `draft` or `verified`.

---

## 1. Architectural principles

| # | Principle | Consequence in the design |
|---|-----------|---------------------------|
| P1 | **Deterministic and reproducible** | Assessment engines are pure TypeScript functions: same inputs + same config versions + same pinned dataset versions → same output. No randomness, no clock reads, no network or database calls inside engines. **Data access is separate:** server-only queries in `lib/geo/queries/` load the data first and hand engines a plain `SiteContext`. |
| P2 | **Traceable** | Every result carries its inputs, dataset/methodology/rule versions and a step-by-step calculation breakdown. Screen and report render the *same* result object. |
| P3 | **Missing stays missing** | `unknown` is a first-class value throughout. A missing layer never becomes "no conflict" or a 0 multiplier. |
| P4 | **Three independent outputs** | CVI/NCVI, DSI and statutory compliance are computed by separate engines and shown separately. Only the overall screening outcome combines them, by an explicit precedence rule. |
| P5 | **Configuration over code** | Parameters, weights, thresholds and rules live in versioned JSON under `data/`, validated by schemas. UI components never hold methodology values. |
| P6 | **Logic separate from presentation** | `lib/` has no React imports; `components/` has no scoring logic. |
| P7 | **AI explains, never decides** | AI receives finished, structured results and writes plain-language text. Every feature works with AI off. |
| P8 | **Minimal infrastructure** | One database (Neon Postgres + PostGIS, free plan) because the MVP demonstrated the need ([decision 0001](docs/decisions/0001-neon-server-side-engines.md)); methodology and rules stay as files in git. No auth, no paid geocoding, no other paid services unless a demonstrated MVP need appears. |
| P9 | **Demo is always labelled** | Draft data and draft rules carry a `demo`/`draft` flag that propagates to the map, scorecard and printed report. |

---

## 2. System context

```mermaid
flowchart LR
    U[Planners · Decision-makers · Agencies<br/>Developers/Consultants · Public] -->|browser| APP

    subgraph Vercel
        FW[Vercel Firewall<br/>rate limits on /api/*]
        APP[Next.js app<br/>pages + client map]
        API[Route handlers<br/>/api/assess · search · upload<br/>layers · data · explain]
        ENG[Pure engines<br/>lib/cvi · suitability · compliance …]
        Q[lib/geo/queries<br/>server-only]
        CFG[Versioned JSON in git<br/>data/ + data/active.json]
    end

    APP --> FW --> API
    API --> Q -->|pinned dataset versions| DB[(Neon Postgres + PostGIS<br/>Singapore · layers · admin areas<br/>places · lots · saved assessments)]
    API --> CFG
    API -->|SiteContext + config| ENG
    API -->|optional| LLM[AI provider<br/>key held server-side]
    APP -->|window.print| PDF[A4 report / PDF]

    MUO[Malaysia Urban Observatory] -. future phase .- APP
```

**Out of scope for the MVP:** user accounts, live agency APIs, nationwide coverage, MUO integration, application submission, automated approval (brief §4). The database is in scope but limited to the MVP: pilot-area layers, admin areas, places, lots and optional saved assessments.

---

## 3. Technology stack

| Layer | Choice | Notes |
|-------|--------|-------|
| Framework | Next.js 16 (App Router), React | Pages render on the server where possible; route handlers for assess, search, upload, layers, data and AI |
| Language | TypeScript, `strict: true` | No `any` in `lib/` |
| Styling | Tailwind CSS | Blue / teal / white theme tokens; separate `print` styles |
| Map | MapLibre GL JS | Client-only component (dynamic import, `ssr: false`) |
| Drawing | MapLibre-compatible draw control | Produces GeoJSON `Polygon` |
| Database | Neon Postgres 18 (`aws-ap-southeast-1`, Singapore) | Free plan; one database branch per Vercel preview via the Neon-managed Vercel integration |
| Spatial analysis | PostGIS (+ `pg_trgm` for search) | Area, intersection, distance, point-in-polygon and fuzzy search on the server; GiST index on every geometry |
| Database access | Drizzle ORM + drizzle-kit migrations; Neon serverless driver | SQL migrations in `drizzle/`, rollbacks in `drizzle/down/`; scripts and tests use node-postgres (`pg`) |
| In-browser previews | Turf.js | Instant area while drawing only; the server value is the one used in results |
| Schema validation | Zod (proposed) | Validates every config/data file at build and load time |
| i18n | Message catalogues (`en`, `ms`) | Bahasa Melayu-ready from day one |
| Tests | Vitest (proposed) + Playwright for the core journey | |
| CI / hosting | GitHub Actions → Vercel previews | CI also migrates, rolls back and tests against a PostGIS container |
| API protection | Vercel Firewall rate-limit rules (ADR-10; plan allowance checked in T-20) | Plus Zod validation and size limits in each route (T-20) |

---

## 4. Layered architecture

```mermaid
flowchart TB
    subgraph Presentation["Presentation — app/ + components/"]
        P1[Pages: dashboard · vulnerability · suitability · results · report]
        P2[Map · Scorecard · Checklist · Decision matrix · Report sections]
    end

    subgraph Application["Application — lib/assessment/"]
        O[Assessment orchestrator<br/>runAssessment()]
    end

    subgraph Domain["Domain engines — lib/ (pure, deterministic)"]
        G[geo<br/>site geometry + overlays]
        C[cvi / ncvi<br/>vulnerability]
        S[suitability<br/>DSI + coverage]
        R[compliance<br/>rules + prohibitions]
        K[checklist + decision matrix]
    end

    subgraph Explain["Explanation — lib/ai/ + app/api/explain"]
        T[Deterministic text templates]
        A[Optional AI explainer]
    end

    subgraph Data["Data access + config"]
        D1[lib/geo/queries — server only<br/>layers · admin areas · places · lots<br/>+ dataset metadata in Neon]
        D2[data/ in git — CVI parameters + classes]
        D3[data/ in git — DSI criteria + weights]
        D4[data/ in git — rules · matrix · open items]
        D5[data/active.json — config + dataset pins]
    end

    Presentation --> Application --> Domain --> Data
    Presentation --> Explain
    Explain -.reads results only.-> Application
```

Dependency direction is strictly downward. Engines never import from `components/` or `app/`, and never import a database client: only `lib/geo/queries/` talks to the database, and the route handler passes its plain results to the pure context builder in `lib/geo/` and then to the engines.

---

## 5. Repository structure

Extends the structure in brief §12.

```text
pesisir-ai/
├── app/
│   ├── [locale]/                     # en | ms
│   │   ├── page.tsx                  # Dashboard / landing
│   │   ├── vulnerability/page.tsx    # Module 1
│   │   ├── suitability/page.tsx      # Module 2
│   │   ├── results/page.tsx          # Scorecards, matrix, checklist
│   │   ├── report/page.tsx           # A4 print layout
│   │   └── data/page.tsx             # Data & methodology: pinned datasets, versions, open items
│   └── api/                          # assess + explain are fixed; other names indicative (T-6, T-7, T-8, T-15 settle them)
│       ├── assess/route.ts           # Load config + site context → runAssessment(); optional save
│       ├── search/route.ts           # Place and lot search
│       ├── upload/route.ts           # Site boundary upload
│       ├── layers/route.ts           # Simplified layers for the map
│       ├── data/route.ts             # Data & methodology endpoint
│       └── explain/route.ts          # Optional server-side AI
├── components/
│   ├── map/                          # MapView, LayerPanel, DrawControl, Legend
│   ├── location/                     # StateDistrictPicker, CoordinateInput, Search
│   ├── assessment/                   # ModuleSelector, DevelopmentForm
│   ├── scorecard/                    # VulnerabilityCard, DsiCard, ComplianceCard, CriterionTable
│   ├── checklist/                    # SubmissionChecklist
│   ├── matrix/                       # DecisionMatrix
│   ├── report/                       # A4 sections, PrintButton
│   └── ui/                           # Badges, StatusLabel, DemoBanner, CoverageMeter
├── lib/
│   ├── assessment/                   # Orchestrator, result assembly, overall outcome
│   ├── geo/                          # Pure: SiteContext builder, LayerFinding mapping
│   │   └── queries/                  # Server only: Neon connection, schema, pinned PostGIS queries
│   ├── cvi/                          # CVIp / CVIb / CVIs engines (per verified method)
│   ├── ncvi/                         # Published NCVI lookup + combined index (when verified)
│   ├── suitability/                  # DSI, coverage, criterion evaluators
│   ├── compliance/                   # Rule matcher, prohibition resolver
│   ├── checklist/                    # Studies, documents, referrals
│   ├── matrix/                       # Issue → action → agency
│   ├── config/                       # Loaders + Zod schemas for data/
│   ├── i18n/
│   ├── ai/                           # Prompt builder, deterministic fallback text, AI spend limits (T-20)
│   ├── api/                          # Server only: strict query validation, route monitoring, AI spend guard (T-20)
│   └── security/                     # Security headers and CSP (T-20)
├── data/                             # Versioned JSON in git (no spatial layers: those are in Neon)
│   ├── active.json                   # Pins: live config versions + live version of each dataset id
│   ├── open-items.json               # Validation register shown on /data
│   ├── cvi/                          # methodology-<version>.json
│   ├── dsi/                          # criteria-<version>.json
│   ├── rules/                        # rules-<version>.json
│   └── matrix/                       # issue-actions-<version>.json
├── drizzle/                          # SQL migrations (+ down/ rollbacks)
├── scripts/                          # Migrate, seed, import, bundle check
├── types/                            # Shared domain types (see §7)
├── messages/                         # en.json, ms.json
├── tests/
│   ├── unit/                         # Engines, edge cases
│   ├── reference/                    # Verified CVI/NCVI + DSI reference scenarios
│   ├── config/                       # Schema validation of every data file
│   ├── db/                           # Integration tests against a disposable database
│   └── e2e/                          # Core user journey
├── public/
├── PROJECT_BRIEF.md
├── ARCHITECTURE.md
├── docs/                             # decisions/, database.md, tickets/, REVIEW.md
├── AGENTS.md
└── README.md
```

---

## 6. Assessment pipeline

### 6.1 Flow

```mermaid
sequenceDiagram
    actor User
    participant UI as UI (client)
    participant RH as /api/assess (server)
    participant Q as lib/geo/queries
    participant Geo as lib/geo
    participant CVI as lib/cvi + ncvi
    participant DSI as lib/suitability
    participant CMP as lib/compliance
    participant OUT as lib/assessment
    participant AI as /api/explain

    User->>UI: Location + module (+ polygon, dev type, activities)
    UI->>RH: AssessmentInput
    RH->>Q: validate polygon, area, overlays, unit lookup (pinned versions)
    Q-->>RH: plain query results
    RH->>Geo: build SiteContext (pure)
    Geo-->>RH: SiteContext (layer hits, unknowns, spatial unit)
    RH->>CVI: SiteContext + methodology config
    CVI-->>OUT: VulnerabilityResult
    alt Development suitability
        RH->>DSI: SiteContext + VulnerabilityResult + DSI config
        DSI-->>OUT: DsiResult
        RH->>CMP: SiteContext + development inputs + rules
        CMP-->>OUT: ComplianceResult
    end
    OUT-->>RH: AssessmentResult (+ checklist, matrix, overall outcome)
    RH-->>UI: AssessmentResult
    UI-)AI: AssessmentResult (optional)
    AI-->>UI: Explanation text (or deterministic fallback)
    User->>UI: Print → A4 report from the same AssessmentResult
```

Module 2 **reuses** the Module 1 `VulnerabilityResult`; the user never re-runs vulnerability manually (brief §5).

### 6.2 Where it runs

All engines run **on the server**, in the `/api/assess` route handler, next to the data (ADR-01). The handler:

1. loads the versioned config and `data/active.json` (`lib/config`);
2. runs the PostGIS queries for the pinned dataset versions (`lib/geo/queries`, server only);
3. turns their plain results into a `SiteContext` (`lib/geo`, pure);
4. calls `runAssessment()` and the pure engines;
5. returns one `AssessmentResult`, which both the results page and the A4 report render.

Layers never ship to the browser in full: the map receives simplified layers from a layer endpoint (T-6), and licensed data such as lot boundaries is returned only per query. The browser may use Turf.js for instant previews (for example the area while drawing), but results always use the server values. `/api/explain` also runs on the server, so the AI key never reaches the client.

Because the engines are pure, they are unit-tested with fixtures and no database.

---

## 7. Core domain types

Indicative shapes for `types/`. Names are stable; fields will grow.

```ts
// ---------- shared ----------
type VerificationStatus = 'draft' | 'verified';
type Tri = 'yes' | 'no' | 'unknown';                 // never collapse unknown

interface VersionRef { id: string; version: string; status: VerificationStatus }

interface Provenance {
  datasets: VersionRef[];
  methodology?: VersionRef;
  dsiConfig?: VersionRef;
  rules?: VersionRef;
  assessedAt: string;                                  // ISO date, set by orchestrator
  isDemo: boolean;                                     // true if ANY input is draft/demo
}

// ---------- inputs ----------
type DevelopmentType =
  | 'residential' | 'commercial' | 'industrial' | 'tourism'
  | 'infrastructure' | 'aquaculture' | 'reclamation';

interface AssessmentInput {
  state: string; district: string;
  point?: [number, number];                            // lon, lat (WGS84)
  site?: GeoJSON.Polygon;
  developmentType?: DevelopmentType;
  activities?: string[];
  notes?: string;                                      // never stored in saved assessments (ADR-08)
}

// ---------- geo ----------
interface LayerFinding {
  layerId: string;
  status: 'intersects' | 'clear' | 'unavailable';      // unavailable ≠ clear
  detail?: { areaM2?: number; distanceM?: number; attributes?: Record<string, unknown> };
}

interface SiteContext {
  input: AssessmentInput;
  areaM2?: number;
  inSupportedArea: Tri;
  spatialUnit: { scale: 'national' | 'state' | 'upzp' | 'site'; id?: string };
  layers: LayerFinding[];
}

// ---------- Module 1 ----------
type VulnerabilitySource = 'published' | 'calculated';

interface VulnerabilityResult {
  source: VulnerabilitySource;                         // published NCVI vs newly calculated
  spatialUnit: SiteContext['spatialUnit'];             // UPZP score ≠ lot-level assessment
  components: Array<{
    component: 'CVIp' | 'CVIb' | 'CVIs';
    value: number | null;                              // null when not computable
    parameters: Array<{ id: string; score: number | null; sourceLayer?: string }>;
    missing: string[];
  }>;
  index: number | null;
  classLabel: string | null;                           // from verified 5-level config only
  limitations: string[];
  breakdown: CalcStep[];
}

// ---------- Module 2: DSI ----------
type CriterionOutcome =
  | 'meets' | 'conditional' | 'does_not_meet'          // scored: 1.0 / 0.5 / 0.0
  | 'insufficient_information'                         // not scored, stays in coverage denominator
  | 'not_applicable';                                  // excluded from both

interface CriterionResult {
  criterionId: string;
  name: string;
  category: 'statutory' | 'policy' | 'guideline' | 'professional' | 'pesisirai';
  applicability: Tri;                                  // unknown is flagged, not treated as N/A
  outcome: CriterionOutcome;
  weight: number;                                      // from config
  multiplier: 1 | 0.5 | 0 | null;
  weightedContribution: number | null;
  evidence: string[];
  reviewingAgency?: string;
  recommendedAction?: string;
}

type DsiValue =
  | { kind: 'score'; dsiPct: number; coveragePct: number; preliminary: boolean }
  | { kind: 'insufficient_information' }              // assessed weight = 0
  | { kind: 'no_applicable_criteria' };               // nothing applies

interface DsiResult {
  value: DsiValue;
  counts: { assessed: number; unknown: number; notApplicable: number; unknownApplicability: number };
  criteria: CriterionResult[];
  missingInformation: string[];
  classLabel: string | null;                           // null until bands are validated
}

// ---------- Module 2: compliance ----------
type Severity = 'advisory' | 'conditional' | 'prohibited';

interface RuleFinding {
  ruleId: string; title: string; severity: Severity;
  status: 'triggered' | 'not_triggered' | 'unresolved';
  verification: VerificationStatus;
  source: { document: string; section?: string; url?: string; version: string };
  authority: string[];
}

interface ComplianceResult {
  findings: RuleFinding[];
  verifiedProhibition: RuleFinding | null;
  unresolvedMandatory: RuleFinding[];
}

// ---------- assembled ----------
type ScreeningOutcome =
  | 'potentially_suitable' | 'conditionally_suitable' | 'significant_constraints'
  | 'prohibited_under_applicable_criteria' | 'insufficient_information';

interface AssessmentResult {
  id: string;                                          // hash of inputs + versions
  context: SiteContext;
  vulnerability: VulnerabilityResult;
  dsi?: DsiResult;
  compliance?: ComplianceResult;
  outcome?: { value: ScreeningOutcome; reason: string; overriddenBy?: string };
  checklist: ChecklistItem[];
  matrix: MatrixRow[];
  provenance: Provenance;
}

interface CalcStep { label: string; expression: string; value: number | string | null }
```

---

## 8. Module designs

### 8.1 `lib/geo` — site geometry and overlays

- **Polygon validation:** closed ring, no self-intersection, minimum vertex count, inside the supported-area mask. Invalid → explicit error message, no assessment.
- **Area:** PostGIS on the polygon cast to `geography`; displayed in m² and hectares. Turf.js may show a preview while drawing; the server value is used in results.
- **Overlays:** for each configured layer, run the PostGIS operation declared in its `datasets.overlay_op` (`intersects`, `within`, `distance`, `contains`) against its **pinned** version. A layer that is not loaded, not pinned or does not cover the site returns `status: 'unavailable'`.
- **Split:** the queries live in `lib/geo/queries/` (server only); turning their results into `SiteContext` and `LayerFinding[]` is pure code in `lib/geo/`.
- **Spatial unit lookup:** finds the UPZP containing (or overlapping) the site and records it, so later steps know a score is inherited from UPZP scale.
- **Coverage check:** if the site lies outside the pilot extent, `inSupportedArea = 'no'` and the UI shows a coverage limitation instead of results.

### 8.2 `lib/cvi` + `lib/ncvi` — Module 1

- **Published path (`ncvi`)**: look up the published NCVI value for the UPZP; return `source: 'published'`, the UPZP id, and the publication reference. Never relabel this as a site-level calculation.
- **Calculated path (`cvi`)**: one function per component (`calcCVIp`, `calcCVIb`, `calcCVIs`). Each reads its parameter list, scoring tables and formula id from `data/cvi/methodology-<version>.json`.
- **Formula registry:** formulas are registered by id (e.g. `cvi.physical.rfzppn2`) and only enabled when the methodology config marks them `verified`. The recorded `CVIp = sqrt(product(fi) / n)` is held as a **draft** formula until checked against RFZPPN-2 (brief §6). No CVIb, CVIs or combined NCVI formula is inferred from it.
- **Missing parameters:** a parameter without data yields `score: null` and is listed in `missing`. The component value is `null` unless the verified method defines a rule for partial inputs.
- **Classification:** five-level labels and boundaries come only from config. If the config has no verified boundaries, `classLabel = null` and the UI shows the numeric value marked "unclassified (draft method)".

### 8.3 `lib/suitability` — DSI and coverage

Each criterion in `data/dsi/criteria-<version>.json` names an **evaluator** (a small pure function in `lib/suitability/evaluators/`) that maps `SiteContext` + `VulnerabilityResult` + development inputs to a `CriterionOutcome` with evidence.

**Scoring (brief §8):**

```text
scored    = criteria where applicability = yes and outcome ∈ {meets, conditional, does_not_meet}
applicable = criteria where applicability = yes and outcome ≠ not_applicable

DSI (%)      = 100 × Σ(Wi × Ri) / Σ(Wi)     over scored
Coverage (%) = 100 × Σ(Wi | scored) / Σ(Wi | applicable)
```

**Decision table for the return value:**

| Condition | `DsiValue` |
|-----------|-----------|
| No criteria with `applicability = yes` | `no_applicable_criteria` (no DSI, no coverage) |
| Applicable exists, `Σ(Wi | scored) = 0` | `insufficient_information` (no DSI — never 0%) |
| Otherwise | `score`, with `preliminary = coveragePct < 100` |

Rules enforced in code and tests:

- `insufficient_information` never receives multiplier 0.
- `applicability = 'unknown'` is counted and flagged separately; it is not treated as `not_applicable`.
- Weights must be non-negative; the loader warns if the full configured set does not total 100.
- `classLabel` stays `null` until validated bands exist in config. No hardcoded bands.

### 8.4 `lib/compliance` — statutory screening

- **Rule matcher:** a rule is triggered when its `jurisdiction`, `developmentTypes` and `triggers` all match. Each trigger is a typed condition evaluated against `SiteContext` (e.g. `{ "layer": "setback-zone", "op": "intersects" }`, `{ "activity": "reclamation" }`).
- **Three-valued result:** if a trigger depends on an `unavailable` layer, the rule is `unresolved`, not `not_triggered`.
- **Prohibitions:** only a rule with `severity: 'prohibited'` **and** `verification: 'verified'` **and** `status: 'triggered'` becomes `verifiedProhibition`. A draft prohibition is shown as "potential restriction — unverified".
- **Independence:** this engine does not read the DSI. High vulnerability alone never creates a prohibition.

### 8.5 `lib/assessment` — overall outcome

The orchestrator assembles everything and derives the screening outcome by explicit precedence:

```mermaid
flowchart TD
    A{Verified applicable<br/>prohibition?} -- yes --> P[Prohibited under applicable criteria<br/>DSI still shown separately]
    A -- no --> B{Outside or unknown supported area,<br/>DSI = insufficient_information,<br/>or a verified mandatory check unresolved?}
    B -- yes --> I[Insufficient Information]
    B -- no --> C{Validated score-to-class<br/>mapping configured?}
    C -- yes --> M[Class from config + rule findings]
    C -- no --> N[No class label —<br/>show numeric preliminary DSI<br/>+ rule findings only]
```

An unresolved verified mandatory check blocks a definitive outcome (brief: "unknown mandatory checks prevent a definitive suitability outcome"); unknown coverage is treated like outside coverage, never as inside. When no DSI criterion applies at all, there is no outcome class. Implemented in `lib/assessment/outcome.ts` (T-14).

`Potentially Suitable`, `Conditionally Suitable` and `Significant Constraints` are only assigned when a validated mapping exists in config (brief §8, acceptance criterion "no unconfigured DSI bands"). Until then the outcome box shows the numeric DSI, coverage and rule findings without a class.

### 8.6 `lib/checklist` and `lib/matrix`

- **Checklist:** built from triggered (and unresolved) rules. Each item carries trigger, applicability, required study/document, agency, source reference and verification status. Unresolved items appear under "To confirm", never as "Not required". An item is labelled **mandatory** only when its rule is verified for that jurisdiction.
- **Decision matrix:** maps issue types raised by DSI criteria and compliance findings (setback conflict, erosion exposure, ecosystem overlap, land-use incompatibility, geological instability, missing information, verified prohibition) to actions and indicative referrals from `data/matrix/`. Every row links back to the finding that produced it.

---

## 9. Data and configuration

### 9.1 Dataset metadata (`datasets` table in Neon)

Every spatial dataset **version** has one row in the `datasets` table (schema in `lib/geo/queries/schema.ts`, see [`docs/database.md`](docs/database.md); both added by T-2). Its features live in `layer_features`, `admin_areas`, `places` or `lots`, each tied to `(dataset_id, dataset_version)`.

| Field | Meaning |
|-------|---------|
| `id`, `version` | Primary key. A dataset id keeps its id across versions |
| `title`, `custodian`, `published`, `coverage`, `scale`, `licence`, `limitations` | Brief §11 metadata |
| `source_crs` | CRS of the source before reprojection; all stored geometry is **EPSG:4326** |
| `source_format` | File format the version was imported from (`shapefile` / `geojson` / `csv`), shown on `/data`; null for versions imported before T-15 |
| `status` | `draft` or `verified` |
| `is_demo` | Demo data, labelled everywhere it appears |
| `layer_id` | Stable id engines refer to (e.g. `setback-zone`); one dataset id per layer id |
| `overlay_op` | `intersects` / `within` / `distance` / `contains` (§8.1) |
| `used_by` | Which CVI parameters, DSI criteria and rule triggers read this layer |
| `attribute_map` | Which feature attributes engines read and what they mean |
| `imported_at`, `sealed_at` | Set by the import; once `sealed_at` is set the version is immutable |

A version is **sealed** when its import completes; database triggers then reject any change to its rows or metadata (only `status` may move from `draft` to `verified`). A correction is a new version.

### 9.1a Active dataset pins

`data/active.json` pins the live version of each config file **and of each dataset id** (ADR-09). Every query on spatial rows filters by the pinned, sealed version (`pinnedRowsFilter` in `lib/geo/queries/features.ts`); an unpinned dataset reads as `unavailable`, never `clear`. Importing a new version changes no result until a reviewed pull request moves the pin, so the same inputs + the same pins always read the same features. Each result's `Provenance` records the pins it used.

### 9.2 Versioned config files

| File | Contents | Validated by |
|------|----------|--------------|
| `data/cvi/methodology-<v>.json` | Parameters, scoring tables, formula ids, 5 class labels + boundaries, status | `CviMethodologySchema` |
| `data/dsi/criteria-<v>.json` | Criteria, category, evaluator id, weight, agency, action, optional bands, status | `DsiConfigSchema` |
| `data/rules/rules-<v>.json` | Rule records (brief §10): id, title, jurisdiction, dev types, triggers, documents, agencies, severity, source doc/section/URL, version, effective dates, status | `RuleSchema` |
| `data/matrix/issue-actions-<v>.json` | Issue → action → referral, and the criterion outcomes and rule findings that raise each issue (`raisedBy`) | `MatrixSchema` |

`data/active.json` pins which version of each is live (and, per §9.1a, which dataset versions). `data/open-items.json` holds the validation register shown on `/data`. Changing a methodology is a reviewed pull request that adds a new versioned file and updates `active.json`; old versions stay so past results remain reproducible.

### 9.3 Draft vs verified

`status: 'draft'` files may be used for demos. If any loaded file is draft or any dataset is `isDemo`, `provenance.isDemo = true` and the **DemoBanner** appears on the map, scorecards and every printed page.

---

## 10. AI explanation

```mermaid
flowchart LR
    R[AssessmentResult] --> F[lib/ai/fallback.ts<br/>deterministic templates]
    R --> B[lib/ai/prompt.ts<br/>structured payload]
    B --> E[/api/explain/]
    E -->|success| X[AI text]
    E -->|error / timeout / no key| F
    X --> V[Display with 'AI-generated' label]
    F --> V2[Display]
```

- **Input:** only the computed `AssessmentResult` (scores, findings, sources). No raw layers, no free-form web access.
- **Prompt rules:** explain contributing factors, constraints, requirements and actions; do not calculate, estimate missing data, cite unlisted legislation, add requirements or imply approval.
- **Output check:** the route rejects responses that contain numbers not present in the input payload (simple guard against invented scores) and falls back to templates.
- **Secrets:** API key in a Vercel environment variable, read only in the route handler.
- **Fallback:** template text built from the same result, so every screen is complete without AI. AI text is labelled as AI-generated and never appears in place of the scorecard.

**As built (T-16):**

| Piece | File | Notes |
|---|---|---|
| Templates | `lib/ai/fallback.ts` | Pure. `AssessmentResult` → message keys under `ai.fallback.*`, rendered by the page in EN or BM. Unknown is named as unknown. |
| Payload and prompt | `lib/ai/prompt.ts` | Pure. Finished results only, already worded in the reader's language; no geometry, layers, notes, ids or timestamps. The prompt names the reply language. |
| Output check | `lib/ai/check.ts` | Pure. Every number in the reply must be in the payload, after normalising formats (`56.7` = `56,7` = `56.70`; `57%` matches `56.7` as a rounding; `1,234.5` = `1.234,5`). Counting words up to ten are allowed; larger spelled-out numbers, quantifiers such as "half" or "twice", and digits from other scripts are rejected. Wording guards: a reply on demo or draft data must say so, and a reply must not state or predict approval (negated phrases pass). **Limit:** a number that is in the payload is accepted wherever it appears, so the check cannot catch a real number put in the wrong place (78.9 given as the DSI); the prompt rule, the "AI-generated" label and the scorecard next to it cover that. |
| Provider call | `lib/ai/provider.ts` | Server only. Vercel AI Gateway (OpenAI-compatible chat completions, plain `fetch`), model `AI_MODEL` (default `anthropic/claude-haiku-5.5`), 8 s timeout, 600-token cap. Key: `AI_PROVIDER_API_KEY`; the deployment's OIDC token is not used, so AI is off wherever the key is not set. |
| Route | `app/api/explain/route.ts` | POST `{ locale, a }` or `{ locale, saved }`. With no key it answers `not_configured` at once, with no database work. Otherwise it recomputes the result on the server (`resultForPage`), never trusting a result from the browser, and answers 200 with the template, plus the AI text when it passed the check. |
| Card | `components/results/ExplanationToggle.tsx` | Shows the template at once (rendered on the server by the results page). It asks for the AI text only when a key is configured, and shows that text, labelled "AI-generated", only in the language and for the result it was made for. A link whose result cannot be loaded gets a "not available" card, never sample figures. |

Rate limiting and the daily spend cap for `/api/explain` come with T-20; until then the key is set for Preview only. With a key, each call recomputes the assessment before calling the provider, which makes it the costliest public route per request.

---

## 11. Presentation and reporting

### 11.1 Screens

| Route | Purpose |
|-------|---------|
| `/[locale]` | Dashboard: map, location picker, module choice, coverage notice |
| `/[locale]/vulnerability` | Module 1 map, layers, vulnerability card |
| `/[locale]/suitability` | Polygon drawing, development form, run assessment |
| `/[locale]/results` | Vulnerability, DSI, coverage, compliance, matrix, checklist, explanation |
| `/[locale]/report` | A4 print layout of the same result |
| `/[locale]/data` | Data & methodology: every pinned dataset with its metadata and demo flag, active methodology/DSI/rules versions with status, open validation items (T-15) |

**State:** the current `AssessmentInput` is encoded in the URL (compressed query or hash) so a result is shareable and reproducible. Opening the URL sends the inputs to `/api/assess`, which recomputes the `AssessmentResult` on the server against the pinned versions; the client holds it in a React context for the results and report pages. Nothing is stored by default. A user may **save** a result (ADR-08): the server stores it in `assessments` with an expiry and returns a link by its id.

### 11.2 Design rules

- Blue / teal / white theme; map-centred layout; responsive desktop and mobile.
- Status always shown as **colour + text label + icon**, never colour alone.
- `unknown`, `unresolved` and `demo` have distinct, visible styles.
- All user-facing strings come from `messages/en.json` and `messages/ms.json`.

### 11.3 A4 report

- `@media print` + `@page { size: A4; margin: … }` styles; the browser's print dialog saves to PDF.
- The map is captured as a static image (`map.getCanvas().toDataURL()` with `preserveDrawingBuffer`) before printing so it renders reliably.
- Tables use `break-inside: avoid` on rows and repeat headers across pages.
- Sections follow brief §14 in order (site → map → vulnerability → DSI → coverage → compliance → matrix → checklist → sources/versions → disclaimer and demo status).
- The report component receives the **same** `AssessmentResult` as the results page; it does not recompute anything.

---

## 12. Quality and testing

| Layer | Tests |
|-------|-------|
| Config | Every file in `data/` passes its Zod schema; weights non-negative; every layer has metadata; every rule has a source |
| Geo | Valid/invalid polygons, area accuracy, unavailable layer → `unavailable` |
| CVI/NCVI | Verified reference cases reproduce published values; UPZP vs site scale kept distinct; missing parameters stay `null` |
| DSI | Multipliers 1.0 / 0.5 / 0.0; insufficient info excluded from numerator but kept in coverage; N/A excluded from both; zero-denominator cases return non-numeric results; coverage falls when evidence is missing |
| Compliance | Verified prohibition overrides high DSI; draft prohibition never shown as definitive; unknown layer → `unresolved` |
| Outcome | No class label appears without a validated mapping |
| Report | Snapshot of report vs results page from the same `AssessmentResult` |
| AI | Works with the endpoint down; fallback text complete |
| E2E | Playwright: select site → draw polygon → run → view results → open report |

**CI (GitHub Actions):** `typecheck` → `lint` → `test` → `next build`, plus a database job that migrates, seeds, rolls back and re-applies every migration and runs `test:db` on a fresh PostGIS container. Vercel builds a preview, with its own Neon branch, for every pull request; the core journey is checked on the preview.

---

## 13. Deployment

```mermaid
flowchart LR
    Dev[Feature branch] -->|PR| GH[GitHub]
    GH -->|Actions: typecheck · lint · test · build| CI{Pass?}
    CI -- yes --> PV[Vercel preview URL]
    PV -->|review + merge| Main[main]
    Main --> Prod[Vercel production]
```

Every Vercel build runs `npm run vercel-build`: migrate → demo seed (not on production) → `next build` → bundle check.

| Vercel environment | Neon branch | Notes |
|--------------------|-------------|-------|
| Production | `production` (project default) | Production deploys apply new migrations to `production` |
| Preview (every PR) | `preview/<git-branch>`, copied from `production` | Created by the Neon-managed Vercel integration; migrated and seeded with demo data; deleted when obsolete |
| Local development | your own Neon branch, never `production` | Set in `.env.local` |

Environment variables (server only; never `NEXT_PUBLIC_` for anything secret):

| Variable | Set by | Used for |
|----------|--------|----------|
| `DATABASE_URL` | Neon–Vercel integration (per deployment) | Pooled connection used by the app |
| `DATABASE_URL_UNPOOLED` | Neon–Vercel integration | Direct connection for migrations and seeding |
| `PRODUCTION_DATABASE_HOST` | Project owner, **Preview only** | Guard: a preview refuses to connect to the production host, and the seed refuses to write demo data there |
| `AI_PROVIDER_API_KEY` | Project owner (optional) | `/api/explain` |
| `AI_DAILY_CAP`, `AI_PER_IP_DAILY_LIMIT`, `AI_TIMEOUT_MS`, `AI_MAX_OUTPUT_TOKENS`, `AI_USAGE_SALT` | Project owner (optional; safe defaults) | AI spend limits ([`docs/api-protection.md`](docs/api-protection.md), T-20) |
| `NEXT_PUBLIC_DEFAULT_LOCALE` | Project owner | Default UI language |

- A build fails if a connection string appears in the browser bundle (`npm run check:bundle`).
- Layers are served from the database, simplified for display; they are not part of the build.
- Setup steps and rollback: [`docs/database.md`](docs/database.md) (added by T-2).

---

## 14. Key decisions

| ID | Decision | Rationale |
|----|----------|-----------|
| ADR-01 | Run assessment engines on the server, in route handlers; engines stay pure and data access is separate (`lib/geo/queries`) | Layers are too large and some data too sensitive to ship to the browser; the server loads data next to the database and returns one result for screen and report ([decision 0001](docs/decisions/0001-neon-server-side-engines.md)) |
| ADR-02 | Map layers, admin areas, places and lots in Neon Postgres + PostGIS; methodology, criteria, rules, matrix and open items as versioned JSON in git | PostGIS handles large overlays and lot search with indexes; config stays reviewable line by line in PRs (brief §11–12) |
| ADR-03 | Three-valued logic (`yes`/`no`/`unknown`) everywhere | Missing data must never read as a pass |
| ADR-04 | Formula registry gated by `verified` status | Draft methods can be demonstrated but are always labelled |
| ADR-05 | No hardcoded weights, bands or thresholds | Brief §2, §8: none have been agreed |
| ADR-06 | Overall outcome by explicit precedence, DSI kept visible | Verified prohibition must win without hiding the numeric result |
| ADR-07 | AI behind one server route with deterministic fallback | Keeps keys server-side; core works with AI off |
| ADR-08 | URL-encoded inputs by default, no accounts; optional saved results with retention | Shareable, reproducible results without auth. A save stores inputs, versions and result in `assessments`, never free-text notes, with `expires_at` (default **100 days**, agreed by the project owner on 2 December 2026); a scheduled clean-up deletes expired rows |
| ADR-09 | Active dataset pins: sealed, immutable dataset versions; `data/active.json` pins the live version of each dataset id and every query filters by it | Same inputs + same pins → same features; a new import changes nothing until a reviewed PR moves the pin |
| ADR-10 | Rate limiting with Vercel Firewall rate-limit rules per IP on `/api/*` (plus `checkRateLimit` from `@vercel/firewall` where a route needs its own limit), not an in-app limiter in `proxy.ts` | Stops abuse at the edge before a function or the database wakes up; serverless functions share no memory, so an in-app limiter would need an extra store. T-20: one rule on `/api/*` (60 requests / 60 s per IP), which fits the Hobby plan's one-rule allowance; per-route limits for AI use the `ai_usage` counters instead ([`docs/api-protection.md`](docs/api-protection.md)) |

---

## 15. Future extension points

| Future need | Where it plugs in |
|-------------|-------------------|
| MUO integration | Replace static loaders in `lib/config` with an adapter; engines unchanged |
| Vector tiles | Serve layers as tiles from PostGIS instead of simplified GeoJSON; keep `LayerFinding` contract |
| More jurisdictions | Add rule files per jurisdiction; matcher already filters by jurisdiction |
| Accounts | Tie saved assessments to a user; today they are reached only by an unguessable id |

---

## 16. Open items (from brief §17)

These block **operational** use, not development. Each maps to the config file that will hold the answer.

| Open item | Config location | Blocks |
|-----------|-----------------|--------|
| Official CVI/NCVI equations, parameter scores, 5-class boundaries | `data/cvi/methodology-<v>.json` | Calculated vulnerability, classification |
| DSI criteria, weights, numeric bands, minimum coverage policy | `data/dsi/criteria-<v>.json` | DSI class labels |
| Pilot geography and authorised datasets (incl. cadastral lots) | `datasets` table in Neon, pins in `data/active.json` | Non-demo results, lot search |
| Jurisdictional rules, prohibitions, OSC checklists | `data/rules/rules-<v>.json` | Verified prohibitions, mandatory checklist items |
| Reference scenarios and technical reviewers | `tests/reference/` | Validation phase sign-off |

---

*PesisirAI provides preliminary decision support. It does not grant statutory planning approval.*
