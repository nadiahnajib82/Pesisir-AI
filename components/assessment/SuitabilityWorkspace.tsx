"use client";

import { useState } from "react";

import { useT } from "@/components/i18n/I18nProvider";
import { SiteMap } from "@/components/map/SiteMap";
import { ButtonLink, Card, Eyebrow, Notice } from "@/components/ui";
import { localePath } from "@/lib/i18n/locales";
import { M2_PER_HECTARE, polygonAreaM2 } from "@/lib/map/area";
import { DEVELOPMENT_TYPES, type SitePolygon } from "@/types";

// Demo form defaults until T-14 wires the assessment input.
const ACTIVITIES: [id: string, on: boolean][] = [
  ["shoreline_building", true],
  ["coastal_engineering_works", true],
  ["land_reclamation", false],
  ["dredging", false],
  ["drainage_outfall", true],
  ["mangrove_clearing", false],
];

export function SuitabilityWorkspace() {
  const t = useT();
  const [site, setSite] = useState<SitePolygon | null>(null);
  const areaM2 = site ? polygonAreaM2(site) : null;
  const n = (v: number, digits: number) => v.toLocaleString(t.locale === "ms" ? "ms-MY" : "en-MY", { minimumFractionDigits: digits, maximumFractionDigits: digits });

  return (
    <main className="flex flex-1 flex-wrap items-stretch">
      <section aria-label={t("ui.map.draw_label")} className="relative min-h-[560px] flex-[999_1_560px] overflow-hidden bg-[#CFE6F2]">
        <SiteMap label={t("ui.map.draw_label")} mode="draw" defaultLayers={["setback-zone", "erosion"]} onSiteChange={setSite} />
      </section>

      <aside className="flex max-w-[520px] flex-[1_1_420px] flex-col gap-5 border-l border-line bg-white p-6">
        <div className="flex flex-col gap-1.5">
          <Eyebrow>{t("ui.suitability.step")}</Eyebrow>
          <h1 className="m-0 font-display text-[26px] font-semibold text-navy">{t("ui.suitability.title")}</h1>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Card tone="panel" className="p-3.5" aria-live="polite">
            <Eyebrow as="div">{t("ui.suitability.site_area")}</Eyebrow>
            {areaM2 === null ? (
              <div className="text-sm text-muted">{t("ui.suitability.no_polygon")}</div>
            ) : (
              <>
                <div className="font-display text-2xl font-bold text-navy">{t("ui.map.area", { ha: n(areaM2 / M2_PER_HECTARE, 2) })}</div>
                <div className="text-xs text-muted">{t("ui.suitability.from_polygon", { m2: n(Math.round(areaM2), 0) })}</div>
              </>
            )}
          </Card>
          <Card tone="panel" className="p-3.5">
            <Eyebrow as="div">{t("ui.suitability.location")}</Eyebrow>
            <div className="text-sm font-semibold">{t("ui.home.pilot_district")}</div>
            <div className="text-xs text-muted">UPZP [ID]</div>
          </Card>
        </div>

        <fieldset className="m-0 flex flex-col gap-2.5 border-0 p-0">
          <Eyebrow as="legend" className="mb-2.5 p-0">{t("ui.suitability.development_type")}</Eyebrow>
          <div className="flex flex-wrap gap-2">
            {DEVELOPMENT_TYPES.map((d) => (
              <label key={d} className="relative inline-flex">
                <input type="radio" name="devtype" value={d} defaultChecked={d === "tourism"} className="peer absolute inset-0 m-0 opacity-0" />
                <span className="inline-flex min-h-10 items-center rounded-full border border-[#B9CCD8] bg-white px-3.5 text-[13px] font-medium peer-checked:border-navy peer-checked:bg-navy peer-checked:text-white peer-focus-visible:outline-3 peer-focus-visible:outline-[#7CC4E8]">{t(`development_type.${d}`)}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="m-0 flex flex-col gap-0.5 border-0 p-0">
          <Eyebrow as="legend" className="mb-2 p-0">{t("ui.suitability.activities")}</Eyebrow>
          {ACTIVITIES.map(([id, on]) => (
            <label key={id} className="flex min-h-9 items-center gap-2.5 text-sm">
              <input type="checkbox" name="activities" value={id} defaultChecked={on} className="h-4.5 w-4.5 accent-teal" />
              {t(`activity.${id}`)}
            </label>
          ))}
        </fieldset>

        <label className="field">{t("ui.suitability.notes")}<textarea placeholder={t("ui.suitability.notes_placeholder")} /></label>

        <Notice>{t("ui.suitability.reuse_notice")}</Notice>

        <div className="mt-auto flex flex-wrap gap-2.5">
          <ButtonLink variant="primary" className="flex-1" href={localePath(t.locale, "/results")}>{t("ui.suitability.run")}</ButtonLink>
          <ButtonLink href={localePath(t.locale, "/")}>{t("ui.common.back")}</ButtonLink>
        </div>
      </aside>
    </main>
  );
}
