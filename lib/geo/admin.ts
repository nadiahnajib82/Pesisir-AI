// States and districts for the location form (T-17). Pure and browser-safe: the shapes
// GET /api/admin-areas answers with, and how its rows are grouped.

import type { DatasetRef } from '@/types';

export interface AdminDistrict {
  code: string;
  name: string;
}

export interface AdminState {
  code: string;
  name: string;
  /** Districts whose parent is this state, by name. */
  districts: AdminDistrict[];
}

export interface AdminAreaList {
  states: AdminState[];
  /** The dataset versions the names come from (demo flag included). */
  datasets: DatasetRef[];
}

export type AdminRow = Record<string, unknown>;

/** Groups the rows into states with their districts. A district with no known parent is left out. Pure. */
export function groupAdminAreas(rows: readonly AdminRow[]): AdminAreaList {
  const states = new Map<string, AdminState>();
  const datasets = new Map<string, DatasetRef>();
  for (const r of rows) {
    const ref: DatasetRef = { id: String(r.dataset_id), version: String(r.dataset_version), status: r.status === 'verified' ? 'verified' : 'draft', isDemo: r.is_demo === true };
    datasets.set(`${ref.id}@${ref.version}`, ref);
    if (r.level === 'state') states.set(String(r.code), { code: String(r.code), name: String(r.name), districts: [] });
  }
  for (const r of rows) {
    if (r.level !== 'district') continue;
    states.get(String(r.parent_code ?? ''))?.districts.push({ code: String(r.code), name: String(r.name) });
  }
  const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);
  const list = [...states.values()].sort(byName);
  for (const s of list) s.districts.sort(byName);
  return { states: list, datasets: [...datasets.values()] };
}
