"use client";

import { useT } from "@/components/i18n/I18nProvider";
import { StatusPill } from "@/components/ui";
import { layerColour } from "@/lib/map/style";
import type { LayerInfo } from "@/lib/map/api";
import type { LayerLoad } from "./useMapData";

/** Layer toggles. Unavailable layers stay listed, disabled, so their absence is visible. */
export function LayerPanel({
  layers,
  unavailable,
  visible,
  loads,
  onToggle,
  overview,
}: {
  layers: LayerInfo[];
  unavailable: string[];
  visible: ReadonlySet<string>;
  loads: Record<string, LayerLoad>;
  onToggle: (layerId: string, on: boolean) => void;
  overview?: { on: boolean; onToggle: (on: boolean) => void };
}) {
  const t = useT();
  const name = (id: string, fallback?: string) => {
    const label = t(`layer.${id}`);
    return label === `layer.${id}` ? (fallback ?? id) : label;
  };
  return (
    <fieldset className="m-0 flex flex-col gap-1 border-0 p-0">
      <legend className="sr-only">{t("ui.map.layers")}</legend>
      {overview && (
        <label className="flex min-h-8 items-center gap-2.5 text-[13px]">
          <input type="checkbox" checked={overview.on} onChange={(e) => overview.onToggle(e.target.checked)} />
          {t("ui.map.overview")}
        </label>
      )}
      {layers.map((l) => {
        const load = loads[l.layerId];
        return (
          <label key={l.layerId} className="flex min-h-8 items-center gap-2.5 text-[13px]">
            <input type="checkbox" checked={visible.has(l.layerId)} onChange={(e) => onToggle(l.layerId, e.target.checked)} />
            <span aria-hidden="true" className="h-2.5 w-2.5 flex-none rounded-sm" style={{ background: layerColour(l.layerId) }} />
            <span className="flex-1">{name(l.layerId, l.title)}</span>
            {l.dataset.isDemo && <span className="sr-only">({t("ui.map.demo_tag")})</span>}
            {load?.state === "loading" && <span className="text-[11px] text-muted">{t("ui.map.layer_loading")}</span>}
            {load?.state === "failed" && <span className="text-[11px] text-[var(--color-no-fg)]">{t("ui.map.layer_failed")}</span>}
          </label>
        );
      })}
      {unavailable.map((id) => (
        <label key={id} className="flex min-h-8 items-center gap-2.5 text-[13px] text-[#6B7A86]">
          <input type="checkbox" disabled />
          <span className="flex-1">{name(id)}</span>
          <StatusPill status="unknown">{t("ui.map.layer_unavailable")}</StatusPill>
        </label>
      ))}
    </fieldset>
  );
}
