# PesisirAI

**Plan Smart. Protect Better.** A GeoAI coastal planning decision-support MVP.

This repository currently holds **clickable screen mockups** of the MVP, built with Next.js, React, TypeScript and Tailwind CSS. Every value on screen is illustrative demo data. There is no backend, no real map and no calculation engine yet.

- Scope and rules: [PROJECT_BRIEF.md](PROJECT_BRIEF.md)
- Planned architecture: [ARCHITECTURE.md](ARCHITECTURE.md)

## Screens

| Route | Screen |
| --- | --- |
| `/` | Home / dashboard |
| `/vulnerability` | Coastal vulnerability (Module 1) |
| `/suitability` | Development site setup (Module 2) |
| `/results` | Results summary |
| `/results/scorecard` | DSI scorecard |
| `/results/compliance` | Compliance and actions |
| `/results/checklist` | Submission checklist |
| `/report` | A4 report preview (prints to PDF) |
| `/data` | Data and methodology |

## Run locally

Requires Node.js 22 or later.

```bash
npm install
npm run dev
```

Then open http://localhost:3000.

## Checks

```bash
npm run typecheck
npm run lint
npm run build
```

## Status

Mockup only. Numbers, places, rule sources and dataset versions are placeholders and must not be read as an official assessment. PesisirAI provides preliminary decision support and does not grant planning approval.
