"use client";

import { useT } from "@/components/i18n/I18nProvider";
import { StatusPill } from "@/components/ui";
import { CLASS_COLOURS, layerColour, POINT_COLOUR, SITE_COLOUR, UNCLASSIFIED_COLOUR } from "@/lib/map/style";

export interface LegendProps {
  /** Overview shown: the class levels present (verified only) and whether any UPZP is unclassified. */
  overview?: { levels: { level: number; label: string }[]; unclassified: boolean } | null;
  layers: string[];
  site?: boolean;
  point?: boolean;
  isDemo: boolean;
}

function Swatch({ colour, dashed = false }: { colour: string; dashed?: boolean }) {
  return <span aria-hidden="true" className="inline-block h-3 w-4 flex-none rounded-sm" style={{ background: dashed ? "transparent" : colour, border: dashed ? `2px dashed ${colour}` : `1px solid rgba(11,59,92,.25)` }} />;
}

/** Every symbol on the map with its meaning in words. */
export function Legend({ overview, layers, site, point, isDemo }: LegendProps) {
  const t = useT();
  const layerName = (id: string) => {
    const label = t(`layer.${id}`);
    return label === `layer.${id}` ? id : label;
  };
  return (
    <section aria-label={t("ui.map.legend")} className="flex flex-col gap-1.5 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="lbl">{t("ui.map.legend")}</span>
        {isDemo && <StatusPill status="demo">{t("ui.status.demo")}</StatusPill>}
      </div>
      {overview && (
        <ul className="m-0 flex list-none flex-col gap-1 p-0">
          {overview.levels.map((c) => (
            <li key={c.level} className="flex items-center gap-2"><Swatch colour={CLASS_COLOURS[c.level] ?? UNCLASSIFIED_COLOUR} />{c.label}</li>
          ))}
          {overview.unclassified && (
            <li className="flex flex-col gap-0.5">
              <span className="flex items-center gap-2"><Swatch colour={UNCLASSIFIED_COLOUR} />{t("ui.map.unclassified")}</span>
              <span className="text-muted">{t("ui.map.unclassified_note")}</span>
            </li>
          )}
        </ul>
      )}
      {layers.length > 0 && (
        <ul className="m-0 flex list-none flex-col gap-1 p-0">
          {layers.map((id) => (
            <li key={id} className="flex items-center gap-2"><Swatch colour={layerColour(id)} />{layerName(id)}</li>
          ))}
        </ul>
      )}
      {site && <span className="flex items-center gap-2"><Swatch colour={SITE_COLOUR} />{t("ui.map.site")}</span>}
      {point && (
        <span className="flex items-center gap-2">
          <span aria-hidden="true" className="inline-block h-3 w-3 rounded-full border-2 border-white" style={{ background: POINT_COLOUR }} />
          {t("ui.map.selected_point")}
        </span>
      )}
      <span className="text-muted">{t("ui.map.basemap")}</span>
    </section>
  );
}
