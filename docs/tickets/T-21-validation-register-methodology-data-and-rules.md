# T-21 · Validation register: methodology, data and rules (non-code)

**Labels:** `validation` · **GitHub issue:** [#21](https://github.com/nadiahnajib82/Pesisir-AI/issues/21) · **Index:** [all tickets](README.md)

## Summary
Track the decisions only PLANMalaysia and the technical agencies can make. Results stay labelled "demo" until these are resolved (brief §15 phase 6, §17).

## Items
- [ ] Official CVI/NCVI equations, parameter scores and 5-class boundaries (RFZPPN-2) → `data/cvi/`
- [ ] DSI criteria, weights, numeric bands and minimum coverage policy → `data/dsi/`
- [ ] Pilot geography and authorised datasets, with licence, coverage and limitations → `datasets` + `active.json`
- [ ] Jurisdictional rules, statutory restrictions and local OSC checklists → `data/rules/`
- [ ] Cadastral (lot boundary) dataset for lot search; custodian to confirm (PTG / JUPEM) → [T-8](T-08-place-and-lot-search.md)
- [ ] Representative reference scenarios (CVI/NCVI and DSI) and named technical reviewers → `tests/reference/`

## For each item
Owner, agency contact, target date, and the config file or dataset that will hold the answer. Keep `data/open-items.json` ([T-3](T-03-config-layer-methodology-rules-and-active.md)) in sync so `/data` shows the current state.

## Acceptance criteria
- [ ] Every item has an owner and target date
- [ ] Each resolved item lands as a new verified config or dataset version

## Depends on
None
