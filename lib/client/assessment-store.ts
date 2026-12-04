// The assessment results the browser has already loaded (T-17). Browser code only.
//
// Every results screen (summary, scorecard, compliance, checklist), the vulnerability screen and
// the report read their AssessmentResult through here, keyed by the reference in the URL:
// `?a=<share parameter>` (the inputs, recomputed by GET /api/assess) or `?saved=<id>` (read back by
// GET /api/assessments/{id}). A result is fetched once per reference and then reused:
//   - switching tab, or switching EN ↔ BM (which remounts the `[locale]` layout), finds it in memory,
//     so the assessment is not run again (T-17 acceptance criterion);
//   - reloading the tab finds it in sessionStorage.
// Running a new assessment (POST /api/assess) primes the store before navigating to its results,
// so that first view does not run it a second time either.
//
// sessionStorage belongs to one tab, can be full or switched off, and throws in some contexts:
// every access is wrapped, and the memory copy is enough on its own.

import { RATE_LIMITED } from '@/lib/api/client';
import { getWithRetry } from '@/lib/api/retry';
import { encodeShareParam } from '@/lib/assessment/input';
import type { AssessmentInput, AssessmentResult, Msg } from '@/types';

export type ResultRef = { a: string } | { saved: string };

export interface SavedInfo {
  id: string;
  expiresAt: string;
}

export interface StoredResult {
  result: AssessmentResult;
  saved?: SavedInfo;
}

export type LoadOutcome = ({ ok: true } & StoredResult) | { ok: false; errors: Msg[] };

/** Results kept in memory and in sessionStorage. Each can be a few hundred KB. */
export const MAX_CACHED_RESULTS = 6;
const STORAGE_PREFIX = 'pesisir-result:';
const STORAGE_INDEX = 'pesisir-results';

const UNAVAILABLE: Msg = { key: 'assessment.unavailable' };

/** The result reference in a URL's query. `saved` wins, as on the server (lib/geo/queries/page-result). */
export function refFromSearch(search: URLSearchParams | string): ResultRef | null {
  const params = typeof search === 'string' ? new URLSearchParams(search) : search;
  const saved = params.get('saved');
  if (saved) return { saved };
  const a = params.get('a');
  return a ? { a } : null;
}

/** The query string for a reference, without the leading `?`. */
export function refQuery(ref: ResultRef): string {
  return 'saved' in ref ? `saved=${encodeURIComponent(ref.saved)}` : `a=${encodeURIComponent(ref.a)}`;
}

export const refKey = (ref: ResultRef): string => ('saved' in ref ? `saved:${ref.saved}` : `a:${ref.a}`);

// ---- memory ----

const memory = new Map<string, StoredResult>();
const inFlight = new Map<string, Promise<LoadOutcome>>();

function remember(key: string, stored: StoredResult): void {
  memory.delete(key);
  memory.set(key, stored);
  while (memory.size > MAX_CACHED_RESULTS) memory.delete(memory.keys().next().value!);
}

// ---- sessionStorage ----

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

function readIndex(s: Storage): string[] {
  try {
    const raw = JSON.parse(s.getItem(STORAGE_INDEX) ?? '[]') as unknown;
    return Array.isArray(raw) ? raw.filter((k): k is string => typeof k === 'string') : [];
  } catch {
    return [];
  }
}

function persist(key: string, stored: StoredResult): void {
  const s = storage();
  if (!s) return;
  try {
    const index = readIndex(s).filter((k) => k !== key);
    index.push(key);
    while (index.length > MAX_CACHED_RESULTS) s.removeItem(STORAGE_PREFIX + index.shift()!);
    s.setItem(STORAGE_PREFIX + key, JSON.stringify(stored));
    s.setItem(STORAGE_INDEX, JSON.stringify(index));
  } catch {
    // Full or switched off: the memory copy still serves this tab.
  }
}

function restore(key: string): StoredResult | null {
  const s = storage();
  if (!s) return null;
  try {
    const raw = s.getItem(STORAGE_PREFIX + key);
    if (!raw) return null;
    const stored = JSON.parse(raw) as StoredResult;
    return stored && typeof stored === 'object' && stored.result && typeof stored.result.id === 'string' ? stored : null;
  } catch {
    return null;
  }
}

// ---- public API ----

/** The result already in memory for this reference, without any I/O. Safe during render. */
export function peekResult(ref: ResultRef): StoredResult | null {
  return memory.get(refKey(ref)) ?? null;
}

/** The result in memory or sessionStorage, without a network request. */
export function readCachedResult(ref: ResultRef): StoredResult | null {
  const key = refKey(ref);
  const hit = memory.get(key);
  if (hit) return hit;
  const restored = restore(key);
  if (restored) remember(key, restored);
  return restored;
}

/** Stores a result under a reference, e.g. the one a POST just returned. */
export function primeResult(ref: ResultRef, stored: StoredResult): void {
  const key = refKey(ref);
  remember(key, stored);
  persist(key, stored);
}

async function errorsOf(res: Response): Promise<Msg[]> {
  // A 429 from the edge rate limit has Vercel's own body, which carries no message key (T-20).
  if (res.status === 429) return [RATE_LIMITED];
  try {
    const body = (await res.json()) as { errors?: Msg[]; error?: Msg };
    const list = body.errors ?? (body.error ? [body.error] : []);
    return list.length > 0 && list.every((m) => typeof m?.key === 'string') ? list : [UNAVAILABLE];
  } catch {
    return [UNAVAILABLE];
  }
}

async function fetchResult(ref: ResultRef, fetchImpl: typeof fetch): Promise<LoadOutcome> {
  const url = 'saved' in ref ? `/api/assessments/${encodeURIComponent(ref.saved)}` : `/api/assess?a=${encodeURIComponent(ref.a)}`;
  let res: Response;
  try {
    // A read (recompute or read back): retried after a 503, which a waking database can cause.
    res = await getWithRetry(url, { headers: { accept: 'application/json' } }, { fetchImpl });
  } catch {
    return { ok: false, errors: [UNAVAILABLE] };
  }
  if (!res.ok) return { ok: false, errors: await errorsOf(res) };
  try {
    const body = (await res.json()) as AssessmentResult | { id: string; result: AssessmentResult; expiresAt: string };
    const stored: StoredResult =
      'saved' in ref && 'result' in body ? { result: body.result, saved: { id: body.id, expiresAt: body.expiresAt } } : { result: body as AssessmentResult };
    if (!stored.result || typeof stored.result.id !== 'string') return { ok: false, errors: [UNAVAILABLE] };
    return { ok: true, ...stored };
  } catch {
    return { ok: false, errors: [UNAVAILABLE] };
  }
}

/**
 * The result for a reference: from memory or sessionStorage when there, otherwise fetched once
 * (concurrent callers share the same request). Failures are not cached, so a retry fetches again.
 */
export async function loadResult(ref: ResultRef, fetchImpl: typeof fetch = fetch): Promise<LoadOutcome> {
  const cached = readCachedResult(ref);
  if (cached) return { ok: true, ...cached };
  const key = refKey(ref);
  const pending = inFlight.get(key);
  if (pending) return pending;
  const request = fetchResult(ref, fetchImpl).then((outcome) => {
    inFlight.delete(key);
    if (outcome.ok) primeResult(ref, { result: outcome.result, ...(outcome.saved ? { saved: outcome.saved } : {}) });
    return outcome;
  });
  inFlight.set(key, request);
  return request;
}

export type RunOutcome = { ok: true; ref: ResultRef; result: AssessmentResult; savedBecauseTooLong: boolean } | { ok: false; errors: Msg[] };

/**
 * Runs a new assessment and returns the reference to open it with. Inputs small enough for a link
 * get a share link (`?a=`); a site too large for one (ADR-08) is saved instead (`?saved=`), and the
 * caller says so on screen. `notes` go with the request but never into a link or a saved row.
 */
export async function runAssessment(input: AssessmentInput, fetchImpl: typeof fetch = fetch): Promise<RunOutcome> {
  const share = encodeShareParam(input);
  if (!share.ok) {
    const saved = await saveAssessment(input, fetchImpl);
    if (!saved.ok) return saved;
    const loaded = await loadResult({ saved: saved.saved.id }, fetchImpl);
    return loaded.ok ? { ok: true, ref: { saved: saved.saved.id }, result: loaded.result, savedBecauseTooLong: true } : loaded;
  }
  let res: Response;
  try {
    res = await fetchImpl('/api/assess', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(input) });
  } catch {
    return { ok: false, errors: [UNAVAILABLE] };
  }
  if (!res.ok) return { ok: false, errors: await errorsOf(res) };
  let result: AssessmentResult;
  try {
    result = (await res.json()) as AssessmentResult;
  } catch {
    return { ok: false, errors: [UNAVAILABLE] };
  }
  const ref: ResultRef = { a: share.param };
  primeResult(ref, { result });
  return { ok: true, ref, result, savedBecauseTooLong: false };
}

export type SaveOutcome = { ok: true; saved: SavedInfo } | { ok: false; errors: Msg[] };

/** Saves an assessment for sharing (POST /api/assessments; kept for the retention period, T-19). */
export async function saveAssessment(input: AssessmentInput, fetchImpl: typeof fetch = fetch): Promise<SaveOutcome> {
  let res: Response;
  try {
    res = await fetchImpl('/api/assessments', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(input) });
  } catch {
    return { ok: false, errors: [{ key: 'assessment.save.unavailable' }] };
  }
  if (!res.ok) return { ok: false, errors: await errorsOf(res) };
  try {
    const body = (await res.json()) as { id: string; expiresAt: string };
    return typeof body.id === 'string' ? { ok: true, saved: { id: body.id, expiresAt: body.expiresAt } } : { ok: false, errors: [{ key: 'assessment.save.unavailable' }] };
  } catch {
    return { ok: false, errors: [{ key: 'assessment.save.unavailable' }] };
  }
}

// ---- the result being worked on (header links) ----

const CURRENT_KEY = 'pesisir-current';
const CURRENT_EVENT = 'pesisir-current-change';

/**
 * Remembers the result last shown in this tab, so the header's Vulnerability, Results and Report
 * links can open it again instead of a page with no result.
 */
export function rememberCurrent(ref: ResultRef): void {
  const s = storage();
  try {
    s?.setItem(CURRENT_KEY, refQuery(ref));
  } catch {
    // Storage off: the header links then open the "no assessment yet" state.
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(CURRENT_EVENT));
}

/** The query (`a=…` or `saved=…`) of the result last shown in this tab, or null. */
export function currentQuery(): string | null {
  try {
    return storage()?.getItem(CURRENT_KEY) ?? null;
  } catch {
    return null;
  }
}

/** Calls `onChange` whenever the remembered result changes (in this tab or another). */
export function subscribeCurrent(onChange: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener(CURRENT_EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(CURRENT_EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

/** For tests: forget everything held in memory. */
export function clearResultMemory(): void {
  memory.clear();
  inFlight.clear();
}
