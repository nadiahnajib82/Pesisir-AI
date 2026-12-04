"use client";

// Loads what the map shows from the T-6 routes. No database code: plain fetches.
// A failure leaves the map usable (drawing, point picking) and says layers are unavailable.

import { useCallback, useEffect, useRef, useState } from "react";

import { apiErrorMessage } from "@/lib/api/client";
import { getWithRetry } from "@/lib/api/retry";
import { MAP_ENDPOINTS, type LayerFeatures, type LayerList, type OverviewCollection } from "@/lib/map/api";
import type { Msg } from "@/types";

export type LayerLoad =
  | { state: "loading" }
  | { state: "ready"; data: LayerFeatures }
  | { state: "failed"; reason: Msg | null };

export interface MapData {
  list: LayerList | null;
  /** True when /api/layers could not be reached or answered with an error. */
  listFailed: boolean;
  overview: OverviewCollection | null;
  overviewFailed: boolean;
  loads: Record<string, LayerLoad>;
  loadLayer: (layerId: string) => void;
}

async function getJson<T>(url: string, signal?: AbortSignal): Promise<{ ok: true; data: T } | { ok: false; reason: Msg | null }> {
  try {
    // Retried after a 503 or network error: the database may be waking up (lib/api/retry).
    const res = await getWithRetry(url, { signal });
    const body: unknown = await res.json().catch(() => null);
    // apiErrorMessage turns an edge rate-limit 429 into `api.rate_limited` (T-20).
    if (!res.ok) return { ok: false, reason: apiErrorMessage(res.status, body) };
    return { ok: true, data: body as T };
  } catch {
    return { ok: false, reason: null };
  }
}

/** `initialLayers`: layer ids to load as soon as the list shows they are pinned. */
export function useMapData({ overview: wantOverview, initialLayers = [] }: { overview: boolean; initialLayers?: readonly string[] }): MapData {
  const [list, setList] = useState<LayerList | null>(null);
  const [listFailed, setListFailed] = useState(false);
  const [overview, setOverview] = useState<OverviewCollection | null>(null);
  const [overviewFailed, setOverviewFailed] = useState(false);
  const [loads, setLoads] = useState<Record<string, LayerLoad>>({});

  const requested = useRef(new Set<string>());
  const loadLayer = useCallback((layerId: string) => {
    if (requested.current.has(layerId)) return;
    requested.current.add(layerId);
    setLoads((p) => ({ ...p, [layerId]: { state: "loading" } }));
    void getJson<LayerFeatures>(MAP_ENDPOINTS.layer(layerId)).then((r) => {
      if (!r.ok) requested.current.delete(layerId);
      setLoads((p) => ({ ...p, [layerId]: r.ok ? { state: "ready", data: r.data } : { state: "failed", reason: r.reason } }));
    });
  }, []);

  const initialKey = initialLayers.join(",");
  useEffect(() => {
    const ac = new AbortController();
    void getJson<LayerList>(MAP_ENDPOINTS.layers, ac.signal).then((r) => {
      if (ac.signal.aborted) return;
      if (r.ok) {
        setList(r.data);
        for (const id of initialKey ? initialKey.split(",") : []) if (r.data.layers.some((l) => l.layerId === id)) loadLayer(id);
      } else setListFailed(true);
    });
    if (wantOverview) {
      void getJson<OverviewCollection>(MAP_ENDPOINTS.overview, ac.signal).then((r) => {
        if (ac.signal.aborted) return;
        if (r.ok) setOverview(r.data);
        else setOverviewFailed(true);
      });
    }
    return () => ac.abort();
  }, [wantOverview, initialKey, loadLayer]);

  return { list, listFailed, overview, overviewFailed, loads, loadLayer };
}
