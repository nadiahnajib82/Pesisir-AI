# PesisirAI — Architecture

**Plan Smart. Protect Better.**
**Status:** Draft v0.1 — 2 December 2026 · **Scope:** MVP · **Companion to:** [`PROJECT_BRIEF.md`](PROJECT_BRIEF.md)

This document describes how the PesisirAI MVP is built: its layers, modules, data model, assessment pipeline and the rules that keep its results traceable. It implements the brief; where the two disagree, the brief wins and this file is updated.

> **Validation notice.** CVI/NCVI formulas, DSI weights, classification thresholds, datasets and planning rules are **not yet validated** (brief §17). This architecture defines *where* those values live and *how* they flow, never *what* they are. No numeric weight, band or threshold appears in code; all such values come from versioned configuration marked `draft` or `verified`.

---

## 1. Architectural principles

| # | Principle | Consequence in the design |
|---|-----------|---------------------------|
| P1 | **Deterministic and reproducible** | Assessment engines are pure TypeScript functions: same inputs + same config versions → same output. No randomness, no clock reads, no network calls inside engines. |
| P2 | **Traceable** | Every result carries its inputs, dataset/methodology/rule versions and a step-by-step calculation breakdown. Screen and report render the *same* result object. |
| P3 | **Missing stays missing** | `unknown` is a first-class value throughout. A missing layer never becomes "no conflict" or a 0 multiplier. |
| P4 | **Three independent outputs** | CVI/NCVI, DSI and statutory compliance are computed by separate engines and shown separately. Only the overall screening outcome combines them, by an explicit precedence rule. |
| P5 | **Configuration over code** | Parameters, weights, thresholds and rules live in versioned JSON under `data/`, validated by schemas. UI components never hold methodology values. |
| P6 | **Logic separate from presentation** | `lib/` has no React imports; `components/` has no scoring logic. |
| P7 | **AI explains, never decides** | AI receives finished, structured results and writes plain-language text. Every feature works with AI off. |
| P8 | **Minimal infrastructure** | Static data, no database, no auth, no paid services unless a demonstrated MVP need appears. |
| P9 | **Demo is always labelled** | Draft data and draft rules carry a `demo`/`draft` flag that propagates to the map, scorecard and printed report. |

---

## 2. System context

```mermaid
flowchart LR
    U[Planners · Decision-makers · Agencies<br/>Developers/Consultants · Public] -->|browser| APP

    subgraph Vercel
        APP[Next.js app<br/>pages + client map]
        API[/api/explain<br/>server-side route/]
    end

    APP -->|static fetch| DATA[(Static GeoJSON / JSON<br/>in repo: data/ → public/)]
    APP -->|structured result| API
    API -->|optional| LLM[AI provider<br/>key held server-side]
    APP -->|window.print| PDF[A4 report / PDF]

    MUO[Malaysia Urban Observatory] -. future phase .- APP
```

**Out of scope for the MVP:** user accounts, live agency APIs, spatial database, nationwide coverage, MUO integration, application submission, automated approval (brief §4).

---

## 3. Technology stack

| Layer | Choice | Notes |
|-------|--------|-------|
| Framework | Next.js (App Router), React | Static pages where possible; one server route for AI |
| Language | TypeScript, `strict: true` | No `any` in `lib/` |
| Styling | Tailwind CSS | Blue / teal / white theme tokens; separate `print` styles |
| Map | MapLibre GL JS | Client-only component (dynamic import, `ssr: false`) |
| Drawing | MapLibre-compatible draw control | Produces GeoJSON `Polygon` |
| Spatial analysis | Turf.js | Area, intersection, buffer/distance, point-in-polygon |
| Schema validation | Zod (proposed) | Validates every config/data file at build and load time |
| i18n | Message catalogues (`en`, `ms`) | Bahasa Melayu-ready from day one |
| Tests | Vitest (proposed) + Playwright for the core journey | |
| CI / hosting | GitHub Actions → Vercel previews | |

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

    subgraph Data["Data & config — data/ (versioned, schema-validated)"]
        D1[Spatial layers]
        D2[CVI parameters + classes]
        D3[DSI criteria + weights]
        D4[Rules]
        D5[Dataset metadata]
    end

    Presentation --> Application --> Domain --> Data
    Presentation --> Explain
    Explain -.reads results only.-> Application
```

Dependency direction is strictly downward. Engines never import from `components/` or `app/`.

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
│   │   └── report/page.tsx           # A4 print layout
│   └── api/explain/route.ts          # Optional server-side AI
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
│   ├── geo/                          # Polygon validation, area, overlays, unit lookup
│   ├── cvi/                          # CVIp / CVIb / CVIs engines (per verified method)
│   ├── ncvi/                         # Published NCVI lookup + combined index (when verified)
│   ├── suitability/                  # DSI, coverage, criterion evaluators
│   ├── compliance/                   # Rule matcher, prohibition resolver
│   ├── checklist/                    # Studies, documents, referrals
│   ├── matrix/                       # Issue → action → agency
│   ├── config/                       # Loaders + Zod schemas for data/
│   ├── i18n/
│   └── ai/                           # Prompt builder, deterministic fallback text
├── data/
│   ├── layers/                       # *.geojson spatial layers
│   ├── cvi/                          # methodology-<version>.json
│   ├── dsi/                          # criteria-<version>.json
│   ├── rules/                        # rules-<version>.json
│   ├── matrix/                       # issue-actions-<version>.json
│   ├── metadata/                     # datasets.json (one record per dataset)
│   └── admin/                        # states, districts, supported-area mask
├── types/                            # Shared domain types (see §7)
├── messages/                         # en.json, ms.json
├── tests/
│   ├── unit/                         # Engines, edge cases
│   ├── reference/                    # Verified CVI/NCVI + DSI reference scenarios
│   ├── config/                       # Schema validation of every data file
│   └── e2e/                          # Core user journey
├── public/
├── PROJECT_BRIEF.md
├── ARCHITECTURE.md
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
    participant Geo as lib/geo
    participant CVI as lib/cvi + ncvi
    participant DSI as lib/suitability
    participant CMP as lib/compliance
    participant OUT as lib/assessment
    participant AI as /api/explain

    User->>UI: Location + module (+ polygon, dev type, activities)
    UI->>Geo: validate polygon, compute area, overlay layers
    Geo-->>UI: SiteContext (layer hits, unknowns, spatial unit)
    UI->>CVI: SiteContext + methodology config
    CVI-->>OUT: VulnerabilityResult
    alt Development suitability
        UI->>DSI: SiteContext + VulnerabilityResult + DSI config
        DSI-->>OUT: DsiResult
        UI->>CMP: SiteContext + development inputs + rules
        CMP-->>OUT: ComplianceResult
    end
    OUT-->>UI: AssessmentResult (+ checklist, matrix, overall outcome)
    UI-)AI: AssessmentResult (optional)
    AI-->>UI: Explanation text (or deterministic fallback)
    User->>UI: Print → A4 report from the same AssessmentResult
```

Module 2 **reuses** the Module 1 `VulnerabilityResult`; the user never re-runs vulnerability manually (brief §5).

### 6.2 Where it runs

All engines run **client-side** in the browser on static data. This keeps the MVP free of servers and databases, makes results instant, and guarantees the same code produces screen and report output. Only `/api/explain` runs on the server, so the AI key never reaches the client.

If layer sizes later make client-side overlays too slow, the engines can move unchanged into a Next.js route handler, because they are pure functions.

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
  notes?: string;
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
- **Area:** `turf.area` on the WGS84 polygon; displayed in m² and hectares.
- **Overlays:** for each configured layer, run the operation declared in its metadata (`intersect`, `within`, `distance`, `contains`). A layer that is not loaded or does not cover the site returns `status: 'unavailable'`.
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
    A -- no --> B{DSI = insufficient_information<br/>or outside supported area?}
    B -- yes --> I[Insufficient Information]
    B -- no --> C{Validated score-to-class<br/>mapping configured?}
    C -- yes --> M[Class from config + rule findings]
    C -- no --> N[No class label —<br/>show numeric preliminary DSI<br/>+ rule findings only]
```

`Potentially Suitable`, `Conditionally Suitable` and `Significant Constraints` are only assigned when a validated mapping exists in config (brief §8, acceptance criterion "no unconfigured DSI bands"). Until then the outcome box shows the numeric DSI, coverage and rule findings without a class.

### 8.6 `lib/checklist` and `lib/matrix`

- **Checklist:** built from triggered (and unresolved) rules. Each item carries trigger, applicability, required study/document, agency, source reference and verification status. Unresolved items appear under "To confirm", never as "Not required". An item is labelled **mandatory** only when its rule is verified for that jurisdiction.
- **Decision matrix:** maps issue types raised by DSI criteria and compliance findings (setback conflict, erosion exposure, ecosystem overlap, land-use incompatibility, geological instability, missing information, verified prohibition) to actions and indicative referrals from `data/matrix/`. Every row links back to the finding that produced it.

---

## 9. Data and configuration

### 9.1 Dataset metadata (`data/metadata/datasets.json`)

Every spatial or tabular dataset must have a record; the loader refuses to load a layer without one.

```json
{
  "id": "upzp-boundaries",
  "title": "UPZP boundaries",
  "custodian": "PLANMalaysia",
  "file": "layers/upzp.geojson",
  "version": "0.0.0",
  "published": null,
  "coverage": "TBC",
  "crs": "EPSG:4326",
  "scale": "TBC",
  "licence": "TBC",
  "limitations": [],
  "status": "draft",
  "isDemo": true
}
```

GeoJSON is stored in **EPSG:4326**. Source data in other CRSs (e.g. national grids) is reprojected during preparation, and the original CRS is recorded in `limitations` or a `sourceCrs` field.

### 9.2 Versioned config files

| File | Contents | Validated by |
|------|----------|--------------|
| `data/cvi/methodology-<v>.json` | Parameters, scoring tables, formula ids, 5 class labels + boundaries, status | `CviMethodologySchema` |
| `data/dsi/criteria-<v>.json` | Criteria, category, evaluator id, weight, agency, action, optional bands, status | `DsiConfigSchema` |
| `data/rules/rules-<v>.json` | Rule records (brief §10): id, title, jurisdiction, dev types, triggers, documents, agencies, severity, source doc/section/URL, version, effective dates, status | `RuleSchema` |
| `data/matrix/issue-actions-<v>.json` | Issue → action → referral | `MatrixSchema` |

A single `data/active.json` pins which version of each is live. Changing a methodology is a reviewed pull request that adds a new versioned file and updates `active.json`; old versions stay so past results remain reproducible.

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

**State:** the current `AssessmentInput` is encoded in the URL (compressed query or hash) so a result is shareable and reproducible; the `AssessmentResult` is recomputed from it and held in a React context. No server storage.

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

**CI (GitHub Actions):** `typecheck` → `lint` → `test` → `next build`. Vercel builds a preview for every pull request; the core journey is checked on the preview.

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

- Environment variables: `AI_PROVIDER_API_KEY` (optional), `NEXT_PUBLIC_DEFAULT_LOCALE`.
- Static data ships with the build; no external data calls at runtime.
- Large GeoJSON is simplified for display and, if needed, split per state and lazy-loaded.

---

## 14. Key decisions

| ID | Decision | Rationale |
|----|----------|-----------|
| ADR-01 | Run assessment engines client-side | No server/database needed; instant results; same code for screen and report |
| ADR-02 | Static GeoJSON/JSON in the repo | Brief §11–12; versioned with code; reviewable in PRs |
| ADR-03 | Three-valued logic (`yes`/`no`/`unknown`) everywhere | Missing data must never read as a pass |
| ADR-04 | Formula registry gated by `verified` status | Draft methods can be demonstrated but are always labelled |
| ADR-05 | No hardcoded weights, bands or thresholds | Brief §2, §8: none have been agreed |
| ADR-06 | Overall outcome by explicit precedence, DSI kept visible | Verified prohibition must win without hiding the numeric result |
| ADR-07 | AI behind one server route with deterministic fallback | Keeps keys server-side; core works with AI off |
| ADR-08 | URL-encoded inputs, no accounts | Shareable, reproducible results without auth |

---

## 15. Future extension points

| Future need | Where it plugs in |
|-------------|-------------------|
| MUO integration | Replace static loaders in `lib/config` with an adapter; engines unchanged |
| Spatial database / vector tiles | Swap `data/layers` loader for a tile or API source; keep `LayerFinding` contract |
| More jurisdictions | Add rule files per jurisdiction; matcher already filters by jurisdiction |
| Saved assessments / accounts | Persist `AssessmentInput` + `Provenance`; recompute or store `AssessmentResult` |
| Server-side engines | Move pure engines into a route handler without changes |

---

## 16. Open items (from brief §17)

These block **operational** use, not development. Each maps to the config file that will hold the answer.

| Open item | Config location | Blocks |
|-----------|-----------------|--------|
| Official CVI/NCVI equations, parameter scores, 5-class boundaries | `data/cvi/methodology-<v>.json` | Calculated vulnerability, classification |
| DSI criteria, weights, numeric bands, minimum coverage policy | `data/dsi/criteria-<v>.json` | DSI class labels |
| Pilot geography and authorised datasets | `data/metadata/datasets.json`, `data/admin/` | Non-demo results |
| Jurisdictional rules, prohibitions, OSC checklists | `data/rules/rules-<v>.json` | Verified prohibitions, mandatory checklist items |
| Reference scenarios and technical reviewers | `tests/reference/` | Validation phase sign-off |

---

*PesisirAI provides preliminary decision support. It does not grant statutory planning approval.*
