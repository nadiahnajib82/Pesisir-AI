"use client";

// State and district for an assessment (T-17), from GET /api/admin-areas (the pinned
// admin-boundaries data). The chosen names go into `AssessmentInput.state` / `district`, which the
// compliance engine compares with each rule's jurisdiction. A value set elsewhere (a search
// result, a share link) is kept and listed even if the list does not contain it.

import { useEffect, useState } from "react";

import { useT } from "@/components/i18n/I18nProvider";
import { Button } from "@/components/ui";
import { apiErrorMessage } from "@/lib/api/client";
import type { AdminAreaList } from "@/lib/geo/admin";
import type { Msg } from "@/types";

type Loaded = { ok: true; list: AdminAreaList } | { ok: false; error: Msg };

let request: Promise<Loaded> | null = null;

/** The list, fetched once per page load and shared by every picker. */
export function loadAdminAreas(fetchImpl: typeof fetch = fetch): Promise<Loaded> {
  request ??= fetchImpl("/api/admin-areas")
    .then(async (res) => {
      const body: unknown = await res.json().catch(() => null);
      if (!res.ok) return { ok: false as const, error: apiErrorMessage(res.status, body) ?? { key: "geo.admin.unavailable" } };
      return { ok: true as const, list: body as AdminAreaList };
    })
    .catch(() => ({ ok: false as const, error: { key: "geo.admin.unavailable" } }));
  // A failure is not kept, so the next picker tries again.
  void request.then((r) => {
    if (!r.ok) request = null;
  });
  return request;
}

/** For tests. */
export function resetAdminAreas(): void {
  request = null;
}

/** Automatic retries after a failure: a database waking from sleep can miss the first request. */
export const AUTO_RETRIES = 2;
export const RETRY_DELAY_MS = 2_000;

export function AdminAreaSelect({ state, district, onChange, retryDelayMs = RETRY_DELAY_MS }: { state: string; district: string; onChange: (state: string, district: string) => void; retryDelayMs?: number }) {
  const t = useT();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    loadAdminAreas().then((r) => {
      if (!live) return;
      if (!r.ok && attempt < AUTO_RETRIES) {
        timer = setTimeout(() => live && setAttempt((n) => n + 1), retryDelayMs);
        return;
      }
      setLoaded(r);
      // One state (the pilot): choose it, and its district when there is only one.
      if (r.ok && !state && r.list.states.length === 1) {
        const only = r.list.states[0]!;
        onChange(only.name, only.districts.length === 1 ? only.districts[0]!.name : "");
      }
    });
    return () => {
      live = false;
      clearTimeout(timer);
    };
    // Runs per attempt only: choosing the only state must not undo a later choice.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  function retry() {
    setLoaded(null);
    setAttempt((n) => n + 1);
  }

  const states = loaded?.ok ? loaded.list.states : [];
  const stateNames = states.map((s) => s.name);
  if (state && !stateNames.includes(state)) stateNames.push(state);
  const districtNames = states.find((s) => s.name === state)?.districts.map((d) => d.name) ?? [];
  if (district && !districtNames.includes(district)) districtNames.push(district);

  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-2 gap-3">
        <label className="field">
          {t("ui.home.state")}
          <select value={state} onChange={(e) => onChange(e.target.value, "")} aria-busy={loaded === null}>
            <option value="">{t(loaded === null ? "ui.home.loading_areas" : "ui.home.choose_state")}</option>
            {stateNames.map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        <label className="field">
          {t("ui.home.district")}
          <select value={district} onChange={(e) => onChange(state, e.target.value)} disabled={!state}>
            <option value="">{t("ui.home.choose_district")}</option>
            {districtNames.map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
      </div>
      {loaded && !loaded.ok && (
        <div role="alert" className="flex flex-wrap items-center gap-2 text-xs text-[var(--color-no-fg)]">
          <span>{t.msg(loaded.error)}</span>
          <Button onClick={retry}>{t("ui.home.try_again")}</Button>
        </div>
      )}
    </div>
  );
}
