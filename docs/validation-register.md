# Validation register

Some decisions are not the project's to make: only PLANMalaysia and the technical agencies can confirm them. Until they do, results stay labelled **demo** (brief §15 phase 6, §17). This page tracks those decisions ([T-21](tickets/T-21-validation-register-methodology-data-and-rules.md)).

The data behind this page is [`data/open-items.json`](../data/open-items.json). `/data` shows the same register, so keep the two in step: change the JSON first, then this table.

**Owner of every item:** Nadiah Najib (project lead) · **Last reviewed:** 2026-12-04

| Item | Agency | Target date | State | Answer goes to |
|---|---|---|---|---|
| `cvi-methodology`: official CVI/NCVI equations, parameter scores and 5-class boundaries (RFZPPN-2) | PLANMalaysia (RFZPPN-2); JPS for coastal data | 2027-03-31 | open | `data/cvi/` |
| `dsi-criteria`: DSI criteria, weights, numeric bands and minimum coverage policy | PLANMalaysia | 2027-03-31 | open | `data/dsi/` |
| `pilot-datasets`: pilot geography and authorised datasets, with licence, coverage and limitations | PLANMalaysia; JUPEM / MaCGDI | 2027-03-31 | open | `datasets` table + `data/active.json` |
| `planning-rules`: jurisdictional rules, statutory restrictions and local OSC checklists | PLANMalaysia; local planning authority (PBT) for OSC checklists | 2027-03-31 | open | `data/rules/` |
| `cadastral-dataset`: cadastral (lot boundary) dataset for lot search; custodian to confirm | JUPEM / state PTG | 2027-03-31 | open | `datasets` table ([T-8](tickets/T-08-place-and-lot-search.md)) |
| `reference-scenarios`: representative CVI/NCVI and DSI reference scenarios and named technical reviewers | PLANMalaysia technical reviewers | 2027-03-31 | open | `tests/reference/` |

## Agency contacts

The repository and `/data` are public. Name a contact by **agency, division or role** only. Never put a person's email, phone number or other personal details here or in `open-items.json`. Keep those in your own notes.

## Updating an item

1. **Work starts** (request sent, meeting held): set `state` to `in_progress`. Update `targetDate` if it changed, and set `updated` to today's date.
2. **The agency answers:** put the answer into the file or dataset named in "Answer goes to" as a **new version** with `status: "verified"`. Pin that version in `data/active.json` (or import and seal the dataset, see [data-import.md](data-import.md)).
3. **Close the item:** set `state` to `resolved` and `resolvedBy` to the new version's `{ "id", "version" }`. The schema rejects `resolved` without `resolvedBy`, and `resolvedBy` on an item that isn't resolved.
4. Update the table above, then open a PR under the ticket that uses the answer, or under T-21.

`tests/config/data-files.test.ts` fails if any item loses its owner, agency or target date.
