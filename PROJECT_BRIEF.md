# PesisirAI — Project Brief and MVP Development Specification

**Tagline:** Plan Smart. Protect Better.  
**Version:** 1.1 — 2 December 2026 (data layer updated by [decision 0001](docs/decisions/0001-neon-server-side-engines.md))  
**Scope:** Minimum Viable Product (MVP)  
**Language:** TypeScript · **Repository:** GitHub · **Deployment:** Vercel

## 1. Purpose

PesisirAI is a GeoAI coastal planning decision-support MVP designed to make coastal vulnerability assessment faster, smarter and more accessible. It brings spatial analysis, reproducible assessments and traceable planning requirements into interactive maps, dashboards, technical scorecards and printable reports.

The platform helps planners and decision-makers understand coastal vulnerability and development constraints. It also helps developers, consultants and the public identify relevant technical assessments, document submissions and agency referrals before preparing a development application.

The MVP demonstrates core analytical value using available, verified data. It is intended to complement the Malaysia Urban Observatory (MUO), with full integration reserved for a later phase. It provides preliminary decision support and does not grant statutory planning approval.

## 2. Specification status

This document consolidates the agreed two-module MVP and the latest percentage-based Development Suitability Index (DSI) revision from the referenced Project Brief Approach conversation. The detailed feasibility and institutional report is a separate workstream.

- **Agreed functional scope:** two assessment modules, maps, dashboards, technical scorecards, suitability percentage, submission checklists and printable A4 reports.
- **Confirmed delivery choices:** TypeScript, GitHub and Vercel.
- **Proposed implementation configuration:** Next.js, React, Tailwind CSS, MapLibre, Neon Postgres with PostGIS, Turf.js (in-browser previews), GeoJSON and JSON.
- **Validation required:** complete official CVI/NCVI methodology, DSI criterion weights and classification thresholds, spatial datasets, and jurisdiction-specific planning and submission rules.

The retrieved discussion does not supply a recoverable numeric DSI weight table or percentage classification boundaries. Do not invent these or present them as agreed standards. The 65% and 70% examples in the discussion were illustrative assessments, not fixed scoring parameters.

## 3. Users and intended outcomes

| User | Intended outcome |
| --- | --- |
| Town planners | Understand vulnerability, suitability and planning constraints |
| Decision-makers | Review risks, evidence and recommended actions |
| Technical agencies | Identify relevant issues and assessment requirements |
| Developers and consultants | Identify site constraints, studies and submission documents |
| General public | Access understandable coastal risk and development guidance |

## 4. MVP boundaries

### Included

- Interactive coastal map and available spatial layers.
- Location search or selection, coordinate entry and site polygon drawing.
- Coastal vulnerability assessment using verified CVI/NCVI methodology or clearly identified published assessments.
- Contributing-factor analysis and vulnerability classification.
- Coastal development suitability assessment with weighted DSI percentage and assessment coverage.
- Independent statutory compliance screening and prohibition overrides.
- Site-specific technical assessment, document submission and agency referral checklist.
- Issue–action–agency decision matrix and evidence-based recommendations.
- Dashboards, detailed technical scorecards and A4 print/PDF-saving layouts.
- AI-assisted explanation of structured results, with a non-AI fallback.

- Place-name and lot-number search within the pilot area.
- Optional saving of an assessment result, with automatic expiry.

### Deferred or excluded

User accounts, live inter-agency connections, nationwide operational coverage and full MUO integration are deferred.

A spatial database is **no longer deferred**, but it is scoped to the MVP: one Neon Postgres + PostGIS database holding the pilot-area map layers, administrative areas, places, lots and optional saved assessments ([decision 0001](docs/decisions/0001-neon-server-side-engines.md)). Methodology and rules stay as versioned files in git. No admin interface, data editing in the app, multi-tenant data or live agency feeds. Actual application submission and automated statutory approval are excluded. Do not expand the MVP into a full production platform or include the separate feasibility report.

## 5. User journey

1. Select a state, district and location using search, coordinates or the map.
2. Choose coastal vulnerability assessment or development suitability assessment.
3. For development screening, draw a site boundary and select development type and activities; calculate site area from the polygon.
4. Run spatial analysis, vulnerability assessment and applicable rule checks.
5. Review vulnerability, DSI, assessment coverage, constraints and compliance findings.
6. Review recommended actions, required studies, documents and agency referrals.
7. Print or save the assessment as an A4 PDF using the browser print function.

Development suitability must reuse the shared vulnerability results without requiring the user to repeat the assessment manually.

## 6. Module 1 — Coastal Vulnerability Assessment

### Methodology and components

Use the RFZPPN-2 methodology as the reference framework, subject to checking its complete formulas, parameter tables and thresholds before implementation.

| Component | Proposed data categories |
| --- | --- |
| Physical vulnerability (CVIp) | Geology, geomorphology, erosion, tidal range, sea-level rise and natural hazards |
| Biodiversity vulnerability (CVIb) | Mangroves, coral reefs, seagrass, protected areas and sensitive ecosystems |
| Socio-economic vulnerability (CVIs) | Population, infrastructure, public facilities and development activities |

The prior specification recorded the physical formula as `CVIp = sqrt(product(fi) / n)`, where `fi` is a parameter score and `n` is the parameter count. Verify this against the original methodology and its applicable parameter set before enabling operational calculations. Do not infer biodiversity, socio-economic or combined NCVI formulas from this expression.

Use five-level vulnerability classification with labels and numerical boundaries taken from the verified methodology. Keep all parameter definitions, scoring tables and classification boundaries in versioned configuration rather than UI components.

### Spatial scale and evidence

- Distinguish national/state overview, Unit Perancangan Zon Pantai (UPZP) assessment units and individual development sites.
- Identify published NCVI values separately from newly calculated results.
- Never represent an inherited UPZP score as an independently calculated lot-level assessment.
- Show the source, spatial unit, contributing factors, missing inputs and limitations for each result.
- Missing data must remain missing; AI must not estimate or manufacture it.
- Calculations must be deterministic, reproducible and traceable to their inputs and methodology version.

## 7. Module 2 — Coastal Development Suitability

### Inputs

State, district, location/coordinates, site polygon, calculated site area, development type, development activities and optional additional information. Proposed development categories are residential, commercial, industrial, tourism, infrastructure, aquaculture and reclamation.

### Assessment categories

Assess available evidence on coastal vulnerability, land-use compatibility, applicable coastal setbacks, environmental sensitivity, hazard exposure, biodiversity, development activities and relevant planning or agency criteria. An unavailable spatial layer must produce an unknown result, not a finding of no conflict.

### Three independent outputs

1. **CVI/NCVI:** coastal vulnerability and contributing factors.
2. **DSI:** weighted development suitability percentage.
3. **Statutory compliance screening:** applicable restrictions, conflicts, prohibitions and mandatory requirements.

A high vulnerability classification alone does not establish prohibition. A high suitability percentage never cancels a verified statutory prohibition.

## 8. Development Suitability Index — latest percentage scoring

The proposed PesisirAI DSI uses Weighted Multi-Criteria Analysis (WMCA). It measures preliminary development suitability, not the probability of obtaining planning approval and not an official PLANMalaysia compliance percentage.

| Criterion outcome | Multiplier | Treatment |
| --- | ---: | --- |
| Meets criteria | 1.0 | Scored |
| Conditional / requires review | 0.5 | Scored |
| Does not meet criteria | 0.0 | Scored |
| Insufficient information | — | Not scored; retain in coverage denominator |
| Not applicable | — | Exclude from scoring and coverage denominators |

For applicable criteria with sufficient information:

```text
DSI (%) = 100 × sum(Wi × Ri) / sum(Wi)
```

`Wi` is the configured criterion weight and `Ri` is its multiplier. Both sums use assessed, applicable criteria only. Weights must be explicit, non-negative and versioned; the configured full criterion set should total 100%.

### Coverage and missing information

Display assessment coverage alongside every DSI value. As a transparent implementation convention, use weighted coverage:

```text
Coverage (%) = 100 × assessed applicable weight / total applicable weight
```

This coverage formula makes the requested coverage output concrete; it was not explicitly finalised in the source discussion and should be validated with the scoring configuration. Also show assessed, unknown and not-applicable criterion counts and list all missing information.

- Never assign a zero multiplier merely because information is missing.
- If assessed applicable weight is zero, return no DSI and “Insufficient Information”; do not return 0% suitability.
- If no criteria apply, show “No applicable criteria” and no numeric DSI or coverage.
- Unknown applicability must be flagged and must not be silently treated as not applicable.
- A partial score must be labelled preliminary and must not imply full assessment coverage.

### Classification and overrides

The agreed screening labels are:

| Outcome | Meaning |
| --- | --- |
| Potentially Suitable | No conflict identified under available preliminary criteria |
| Conditionally Suitable | Further assessment, mitigation or agency review needed |
| Significant Constraints | Major risks or planning conflicts identified |
| Prohibited under applicable criteria | An explicitly documented, verified prohibition applies |
| Insufficient Information | Evidence is inadequate to establish suitability |

Numeric DSI classification thresholds and any minimum coverage threshold remain to be validated and configured. Do not invent percentage bands. Until validated, display the numeric preliminary DSI and evidence-based rule findings without implying an approved score-to-class mapping.

A verified applicable prohibition takes precedence in the overall screening outcome regardless of DSI. Preserve and display the numeric result separately, together with the prohibition source, applicability and responsible authority. Unverified rules must not assert a definitive prohibition. Unknown mandatory conditions must remain visibly unresolved.

## 9. Compliance scorecard and decision matrix

Each criterion row must show its name, applicability, evidence/source, outcome, configured weight, multiplier, weighted contribution, reviewing agency and recommended action. The summary must show DSI, coverage, vulnerability, missing information and prohibition status independently.

Keep statutory requirements, adopted planning policies, technical guidelines, professional recommendations and proposed PesisirAI criteria distinguishable.

For every issue, provide an actionable decision matrix:

| Issue | Potential action | Indicative referral |
| --- | --- | --- |
| Setback conflict | Review layout and development footprint | PBT / JPS |
| Erosion exposure | Obtain site-specific technical assessment | JPS |
| Sensitive ecosystem overlap | Review impacts and alternatives | Relevant environmental agency/custodian |
| Land-use incompatibility | Review applicable plan and procedures | PBT / PLANMalaysia |
| Geological instability | Obtain geological/geotechnical assessment | JMG / relevant authority |
| Missing information | Obtain identified evidence | Relevant data custodian |
| Verified prohibition | Flag restriction and applicable source | Relevant approving authority |

These are illustrative pathways; operational recommendations must follow verified, applicable rules.

## 10. Technical studies and submission checklist

Generate a location-, jurisdiction- and development-specific checklist. Each item must identify the trigger, applicability, required study/document, agency, source reference and verification status.

| Illustrative trigger | Potential requirement | Indicative agency |
| --- | --- | --- |
| Coastal engineering works | Coastal engineering/hydraulic study | JPS |
| Erosion exposure | Coastal erosion assessment | JPS |
| Applicable prescribed activity | EIA screening and applicable assessment | JAS |
| Geological/ground instability | Geological or geotechnical assessment | JMG / relevant authority |
| Reclamation | Relevant hydraulic, environmental and planning studies | Relevant technical agencies |
| Sensitive ecosystem overlap | Ecological assessment and consultation | Relevant environmental agencies |
| Planning application | Development Proposal Report (LCP), where applicable | PBT / PLANMalaysia |
| Drainage/flood impacts | Drainage and stormwater assessment | JPS / PBT |

These triggers are proposed structures, not verified universal requirements. Do not infer that every coastal project requires an EIA. Match applicable rules and local OSC checklists before labelling any document mandatory.

### Rule record

Each versioned rule must store: ID, title, jurisdiction, development types, trigger conditions, required documents, responsible agencies, severity (`advisory`, `conditional`, `prohibited`), source document, section, URL, version, and verification status (`draft`, `verified`). Record effective dates where available and keep draft demonstration rules distinct from verified operational rules.

## 11. Data requirements

Spatial datasets are prepared from source files (GeoJSON, Shapefile or CSV), reprojected to EPSG:4326 and imported into the database as sealed, versioned datasets. Methodology, criteria and rules stay as versioned JSON in git. Use CSV for source tabular inputs when appropriate.

| Dataset | Proposed source/custodian | Source format | Stored in |
| --- | --- | --- | --- |
| UPZP boundaries and published NCVI | PLANMalaysia | GeoJSON / JSON / CSV | Database |
| CVI parameters | PLANMalaysia and technical agencies | JSON / CSV | Git (versioned JSON) |
| Erosion and coastal management zones | JPS / PLANMalaysia | GeoJSON | Database |
| Geology | JMG | GeoJSON | Database |
| Sea-level rise | NAHRIM / relevant agencies | JSON / GeoJSON | Database |
| Land use and zoning | PLANMalaysia / PBT | GeoJSON | Database |
| Sensitive areas and ecosystems | Relevant custodians | GeoJSON | Database |
| Administrative boundaries | Authorised providers | GeoJSON | Database |
| Cadastral lot boundaries (lot search) | State land offices (PTG) / JUPEM — to confirm | GeoJSON / Shapefile | Database (served per query, not downloadable in full) |
| Place names (search) | Authorised providers — to confirm | GeoJSON / CSV | Database |
| Planning and submission criteria | Official documents, agencies and PBT | JSON | Git (versioned JSON) |

Availability, licensing, permissions, accuracy and coverage are not assumed. Cadastral data in particular may be licensed for use in the tool but not for redistribution, so it is queried on the server and never shipped whole to the browser. Each dataset must include source, publication/update date, version, geographic coverage, coordinate reference system, spatial resolution/scale, licensing/access conditions and limitations. Limit the pilot geography to available verified datasets; do not invent a pilot location or nationwide coverage.

Demo data must be labelled in maps, results and printed reports and must never be mistaken for an official site assessment.

## 12. Technical architecture

| Layer | Proposed choice/responsibility |
| --- | --- |
| Application | Next.js, React and strict TypeScript |
| Styling | Tailwind CSS |
| Mapping | MapLibre |
| Spatial analysis | PostGIS on the server for overlay, proximity, area and search; Turf.js only for instant in-browser previews (e.g. area while drawing) |
| Data | Neon Postgres + PostGIS for map layers, administrative areas, places, lots and saved assessments; methodology and rules as versioned JSON in git |
| Assessment | Separate deterministic CVI/NCVI, DSI and compliance modules, run on the server in route handlers; data access kept separate from the pure modules |
| AI | Optional server-side explanation endpoint |
| Reporting | A4 print styles and browser PDF saving |
| Version control and hosting | GitHub and Vercel |

Suggested repository structure:

```text
pesisir-ai/
├── app/                 # Dashboard, vulnerability, suitability, results, report, data
│   └── api/             # Assessment, search, layers, data and optional AI endpoints
├── components/          # Map, dashboard, assessment, scorecard, report
├── lib/
│   ├── geo/             # Site context (pure) + queries/ (server-only database access)
│   ├── cvi/
│   ├── ncvi/
│   ├── suitability/
│   ├── compliance/
│   └── ai/
├── data/                # Methodology, criteria, rules, active version pins, open items
├── drizzle/             # Database migrations
├── types/
├── tests/
├── public/
├── PROJECT_BRIEF.md
├── AGENTS.md
└── README.md
```

Separate assessment logic from presentation. Preserve inputs, data/rule/methodology versions and calculation breakdowns in each assessment result so screen and report outputs remain consistent. Avoid authentication and paid infrastructure unless a demonstrated MVP need requires them. The database meets such a need (layer size, lot search, saved assessments and data that should not ship to every browser) and runs on Neon's free plan; see [decision 0001](docs/decisions/0001-neon-server-side-engines.md). Saved assessments store no free-text notes and expire after a retention period (proposed 90 days, to confirm).

## 13. AI behaviour

AI receives structured, already-computed results and source-backed rule findings. It explains contributing factors, constraints, technical requirements and recommended actions in accessible language.

AI must not calculate authoritative scores independently, invent methodology or legislation, fill missing data, create unsupported requirements or issue approvals. Calculations, maps, scorecards and checklists must remain usable when AI is unavailable. Use deterministic explanatory text as the fallback and keep API credentials server-side.

## 14. Interface and report requirements

- Professional blue, teal and white, map-centred design.
- Clear vulnerability colours with text labels; do not communicate status by colour alone.
- Responsive desktop and mobile layouts and accessible language.
- English and Bahasa Melayu-ready architecture.
- Show data coverage, unknown findings and demonstration labels clearly.

The printable A4 report must contain:

1. Site location, coordinates, area and development type.
2. Location map and relevant spatial constraints.
3. Vulnerability index, classification, spatial unit and contributing factors.
4. DSI percentage, weights, criterion outcomes and calculation breakdown.
5. Assessment coverage, missing inputs and unresolved applicability.
6. Compliance findings, restrictions and prohibition overrides.
7. Issue–action–agency decision matrix.
8. Technical studies and document submission checklist.
9. Sources, dataset/methodology/rule versions, assessment date and limitations.
10. Preliminary decision-support statement and demonstration status where applicable.

Ensure maps, tables and checklist content remain legible and complete across A4 page breaks.

## 15. Development phases

1. **Foundation:** initialise TypeScript application, GitHub workflow, layout and Vercel preview.
2. **Mapping:** load authorised pilot data; implement layers, location selection and polygon drawing.
3. **Vulnerability:** implement validated methods, published-result handling, classifications and evidence traces.
4. **Suitability and compliance:** implement configurable DSI, coverage, independent statutory checks and conditional checklists.
5. **Reporting and explanation:** complete scorecards, A4 reports, decision matrix and optional AI.
6. **Validation:** compare representative scenarios with verified references and technical review before operational use.

Foundation and interface work may proceed while methodology validation is outstanding. Unvalidated calculations and rules may only be demonstrated with explicit labels; they must not be presented as validated operational assessments.

## 16. MVP acceptance criteria

- A user can select a supported site, draw a valid polygon and view its area and relevant layers.
- Unsupported locations and missing datasets produce explicit coverage limitations.
- Verified CVI/NCVI reference cases reproduce expected results and distinguish UPZP from site scale.
- DSI correctly applies multipliers 1.0, 0.5 and 0.0 and excludes unscored/not-applicable criteria as specified.
- Coverage falls when applicable evidence is missing; unknown results are never silently treated as passes.
- Zero-denominator cases return explicit non-numeric outcomes without calculation errors.
- Verified prohibitions remain prominent even when DSI is high.
- No unconfigured DSI percentage bands appear as validated classifications.
- Checklist items are conditional on applicable verified rules and identify sources and agencies.
- Scorecards and printed reports agree on inputs, results, coverage and limitations.
- A4 reports contain readable maps, complete tables and no clipped essential content.
- Core assessment and reporting functions work when the AI service is unavailable.
- Type checking, production build and meaningful calculation/rule tests pass; the Vercel preview completes the core user journey.

## 17. Development constraints and validation register

Do not fabricate data, source links, APIs, regulatory requirements or assessment methodologies. Do not hardcode secrets. Use modular TypeScript, configurable rules and traceable calculations. Test the decision logic and update documentation when it changes.

Before operational assessment, resolve:

- Complete official CVI/NCVI equations, parameter scores and classification thresholds.
- DSI criterion definitions, weights, numeric bands, coverage policy and expert validation.
- Pilot geography, authorised spatial datasets and their limitations.
- Cadastral (lot boundary) data for lot search: custodian (PTG / JUPEM, to confirm), licence and permitted use.
- Retention period for saved assessments (proposed 90 days).
- Applicable jurisdictional rules, statutory restrictions and local submission requirements.
- Representative reference scenarios and technical reviewers.

## 18. Reference starting points

The following were identified in the source discussion. They are starting points for methodology and rule validation, not a claim that every provision has been reverified for this brief.

- [RFZPPN-2 Volume 1](https://myplan.planmalaysia.gov.my/portal-main/publication-details?id=8)
- [RFZPPN-2 Volume 2](https://myplan.planmalaysia.gov.my/portal-main/publication-details?id=9)
- [RFZPPN-2 methodology document](https://myplan.planmalaysia.gov.my/admin/uploads_publication/rancangan-fizikal-zon-persisiran-pantai-negara---2-jilid-2-bab-1---pengenalan-my-09062022.pdf)
- [JPS coastal engineering guidance](https://www.water.gov.my/index.php/pages/view/693)
- Applicable Act 172 provisions, state/local plans, technical agency guidance and local OSC submission checklists, to be verified for the selected jurisdiction.

**Source of agreed scope:** Project Brief Approach conversation, `6b0d1037-597c-83ec-add7-71e31849c307`, including the latest DSI percentage revision and instruction to keep the detailed report separate.
