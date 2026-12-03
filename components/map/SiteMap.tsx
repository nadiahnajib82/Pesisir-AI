"use client";

// The map, loaded only in the browser (MapLibre needs WebGL and window). ARCHITECTURE.md §3.

import dynamic from "next/dynamic";

import { useT } from "@/components/i18n/I18nProvider";
import type { MapViewProps } from "./MapView";

function MapLoading() {
  const t = useT();
  return (
    <div role="status" className="absolute inset-0 flex items-center justify-center bg-[#CFE6F2] text-sm text-body">
      {t("ui.map.loading")}
    </div>
  );
}

export const SiteMap = dynamic<MapViewProps>(() => import("./MapView").then((m) => m.MapView), { ssr: false, loading: MapLoading });
