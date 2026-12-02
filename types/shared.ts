// Shared building blocks used by every PesisirAI domain type (ARCHITECTURE.md §7).

/** A config file or dataset is either still a draft or verified for operational use. */
export type VerificationStatus = 'draft' | 'verified';

/**
 * Three-valued answer. `unknown` is a first-class value and must never be collapsed
 * into `yes` or `no` (principle P3, ADR-03).
 */
export type Tri = 'yes' | 'no' | 'unknown';

/** Points at one version of a config file, methodology or dataset. */
export interface VersionRef {
  id: string;
  version: string;
  status: VerificationStatus;
}

/** A dataset version used by an assessment. Pinned in `data/active.json` (T-2, T-3). */
export interface DatasetRef extends VersionRef {
  isDemo: boolean;
}

/**
 * Translatable text produced by engines. Engines never return English strings;
 * the interface renders `key` through `messages/en.json` or `messages/ms.json`.
 *
 * @example { key: 'geo.layer.unavailable', params: { layer: 'geology' } }
 */
export interface Msg {
  key: string;
  params?: Record<string, string | number>;
}

/** Everything a result depends on, so it can be reproduced and traced (principles P1, P2). */
export interface Provenance {
  /** Every dataset version actually read for this assessment. */
  datasets: DatasetRef[];
  methodology?: VersionRef;
  dsiConfig?: VersionRef;
  rules?: VersionRef;
  matrix?: VersionRef;
  /** ISO 8601 date-time, set by the orchestrator (engines never read the clock). */
  assessedAt: string;
  /** True if ANY input is draft or demo (principle P9). */
  isDemo: boolean;
}

/** One step of a calculation breakdown shown on the scorecard and the report. */
export interface CalcStep {
  label: Msg;
  /** The expression as evaluated, e.g. `100 × 42.5 ÷ 75`. */
  expression: string;
  value: number | string | null;
}
