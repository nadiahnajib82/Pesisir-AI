"use client";

import Link from "next/link";
import { useState } from "react";

import { useT } from "@/components/i18n/I18nProvider";
import { PlaceLotSearch } from "@/components/location/PlaceLotSearch";
import { SiteMap } from "@/components/map/SiteMap";
import { Eyebrow, Notice, PageTitle } from "@/components/ui";
import type { SearchResult } from "@/lib/geo/search";
import { localePath } from "@/lib/i18n/locales";
import type { LonLat, SitePolygon } from "@/types";

const parse = (text: string): number | null => {
  const n = Number(text.trim());
  return text.trim() !== "" && Number.isFinite(n) ? n : null;
};

export function HomeWorkspace() {
  const t = useT();
  const [lat, setLat] = useState("");
  const [lon, setLon] = useState("");
  // A lot chosen in search fills the site polygon (T-8); picking a point clears it.
  const [site, setSite] = useState<SitePolygon | null>(null);
  const [chosen, setChosen] = useState<SearchResult | null>(null);
  const [zoomTo, setZoomTo] = useState<SitePolygon | { type: "Point"; coordinates: LonLat } | null>(null);
  const latN = parse(lat);
  const lonN = parse(lon);
  const point: LonLat | null = latN !== null && lonN !== null && Math.abs(latN) <= 90 && Math.abs(lonN) <= 180 ? [lonN, latN] : null;

  function pick([x, y]: LonLat) {
    setLat(y.toFixed(5));
    setLon(x.toFixed(5));
    setSite(null);
    setChosen(null);
  }

  function select(r: SearchResult) {
    if (r.kind === "place") {
      pick(r.point);
      setZoomTo({ type: "Point", coordinates: r.point });
    } else if (r.site) {
      setLat("");
      setLon("");
      setSite(r.site);
      setZoomTo(r.site);
    }
    setChosen(r);
  }

  function typeCoordinate(set: (v: string) => void, value: string) {
    set(value);
    setSite(null);
    setChosen(null);
  }

  const card = "flex flex-col gap-1 rounded-xl border border-line bg-white p-4 text-ink no-underline hover:border-teal hover:bg-[#F0FAFA]";

  return (
    <main className="flex flex-1 flex-wrap items-stretch">
      <aside className="flex max-w-[460px] flex-[1_1_380px] flex-col gap-5 border-r border-line bg-white p-7">
        <div className="flex flex-col gap-1.5">
          <PageTitle>{t("ui.home.title")}</PageTitle>
          <p className="m-0 text-sm leading-normal text-muted">{t("ui.home.intro")}</p>
        </div>

        <section className="flex flex-col gap-3.5" aria-labelledby="step1">
          <Eyebrow as="h2" id="step1" className="m-0">{t("ui.home.step1")}</Eyebrow>
          <div className="grid grid-cols-2 gap-3">
            <label className="field">{t("ui.home.state")}<select><option>{t("ui.home.pilot_state")}</option></select></label>
            <label className="field">{t("ui.home.district")}<select><option>{t("ui.home.pilot_district")}</option></select></label>
          </div>
          <PlaceLotSearch onSelect={select} />
          {chosen && (
            <Notice tone="success" role="status">
              {chosen.kind === "place" ? t("ui.home.search_selected_place", { name: chosen.name }) : t("ui.home.search_selected_lot", { lot: chosen.lotNo })}
            </Notice>
          )}
          <div className="grid grid-cols-2 gap-3">
            <label className="field">{t("ui.home.latitude")}<input inputMode="decimal" placeholder="0.0000" value={lat} onChange={(e) => typeCoordinate(setLat, e.target.value)} /></label>
            <label className="field">{t("ui.home.longitude")}<input inputMode="decimal" placeholder="0.0000" value={lon} onChange={(e) => typeCoordinate(setLon, e.target.value)} /></label>
          </div>
          <p className="m-0 text-[13px] text-muted">{t("ui.home.or_click")}</p>
        </section>

        <section className="flex flex-col gap-3" aria-labelledby="step2">
          <Eyebrow as="h2" id="step2" className="m-0">{t("ui.home.step2")}</Eyebrow>
          <Link href={localePath(t.locale, "/vulnerability")} className={card}>
            <strong className="text-[15px]">{t("ui.home.vulnerability_title")}</strong>
            <span className="text-[13px] leading-snug text-muted">{t("ui.home.vulnerability_desc")}</span>
          </Link>
          <Link href={localePath(t.locale, "/suitability")} className={card}>
            <strong className="text-[15px]">{t("ui.home.suitability_title")}</strong>
            <span className="text-[13px] leading-snug text-muted">{t("ui.home.suitability_desc")}</span>
          </Link>
        </section>

        <Notice><strong>{t("ui.home.coverage_label")}</strong> {t("ui.home.coverage_text")}</Notice>
      </aside>

      <section aria-label={t("ui.map.label")} className="relative min-h-[560px] flex-[999_1_560px] overflow-hidden bg-[#CFE6F2]">
        <SiteMap label={t("ui.map.label")} mode="point" overview point={point} onPointChange={pick} site={site} zoomTo={zoomTo} />
      </section>
    </main>
  );
}
