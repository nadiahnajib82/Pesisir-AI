// Active dataset pins (T-2 contract; the file itself is T-3).
//
// A dataset version is immutable once imported (sealed). `data/active.json` pins which
// version of each dataset id is live, and **every** query that reads spatial rows filters
// by that pin. Importing a new version therefore changes nothing until a reviewed pull
// request updates active.json — same inputs + same pins → same features (P1).
//
// T-3 loads and validates active.json and passes its `datasets` map here; nothing in this
// folder reads the file directly, so tests can pass pins in.

/** Dataset id → pinned version, e.g. `{ "setback-zone": "2026.1" }`. */
export type DatasetPins = Readonly<Record<string, string>>;

export interface PinnedVersion {
  datasetId: string;
  version: string;
}

/** The pinned version of one dataset, or `undefined` if it is not pinned (→ layer `unavailable`). */
export function pinnedVersion(pins: DatasetPins, datasetId: string): string | undefined {
  return Object.hasOwn(pins, datasetId) ? pins[datasetId] : undefined;
}

/** All pins as (id, version) pairs, sorted by id so generated SQL is stable. */
export function pinList(pins: DatasetPins): PinnedVersion[] {
  return Object.keys(pins)
    .sort()
    .map((datasetId) => ({ datasetId, version: pins[datasetId] }));
}
