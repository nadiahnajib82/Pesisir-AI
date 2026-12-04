"use client";

// The report's location map (T-17). On screen it is a small live map; for printing it is replaced
// by a PNG captured from that map each time it finishes drawing, because a WebGL canvas does not
// print reliably. If no image could be captured (no WebGL, data unavailable), the printed page
// says so instead of showing a blank box.

import { useMemo, useState } from "react";

import { useT } from "@/components/i18n/I18nProvider";
import { SiteMap } from "@/components/map/SiteMap";
import type { AssessmentInput } from "@/types";

/** Constraint layers shown on the report map, when pinned. */
export const REPORT_LAYERS = ["setback-zone", "erosion", "sensitive-ecosystems"] as const;

export function ReportMap({ input }: { input: AssessmentInput }) {
  const t = useT();
  const [png, setPng] = useState<string | null>(null);
  const zoomTo = useMemo(() => input.site ?? (input.point ? { type: "Point" as const, coordinates: input.point } : null), [input]);
  const label = t("ui.report.map_label");
  return (
    <figure className="m-0 flex flex-col gap-1">
      <div className="relative h-[230px] w-full overflow-hidden border border-line bg-[#CFE6F2] print:hidden">
        <SiteMap label={label} bare defaultLayers={[...REPORT_LAYERS]} site={input.site ?? null} point={input.point ?? null} zoomTo={zoomTo} onSnapshot={setPng} />
      </div>
      {png ? (
        // A data: URL captured in the browser; next/image cannot optimise it.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={png} alt={label} className="hidden h-auto w-full border border-line print:block" data-testid="report-map-image" />
      ) : (
        <p className="m-0 hidden border border-dashed border-line p-3 text-muted print:block">{t("ui.report.map_unavailable")}</p>
      )}
      <figcaption className="text-[9.5px] text-muted">
        {t("ui.report.map_caption", { layers: REPORT_LAYERS.map((l) => t(`layer.${l}`)).join(", ") })}
      </figcaption>
    </figure>
  );
}
