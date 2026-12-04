"use client";

// Home (T-17): choose the state and district, then a location (search, coordinates or a map
// click), then an assessment. Coastal vulnerability runs at once for the location; development
// suitability opens the site form with the location filled in.

import { useRouter } from "next/navigation";
import { useState } from "react";

import { useT } from "@/components/i18n/I18nProvider";
import { AdminAreaSelect } from "@/components/location/AdminAreaSelect";
import { PlaceLotSearch } from "@/components/location/PlaceLotSearch";
import { SiteMap } from "@/components/map/SiteMap";
import { Eyebrow, Notice, PageTitle } from "@/components/ui";
import { encodeShareParam } from "@/lib/assessment/input";
import { refQuery, runAssessment } from "@/lib/client/assessment-store";
import type { SearchResult } from "@/lib/geo/search";
import { localePath } from "@/lib/i18n/locales";
import type { AssessmentInput, LonLat, Msg, SitePolygon } from "@/types";

const parse = (text: string): number | null => {
  const n = Number(text.trim());
  return text.trim() !== "" && Number.isFinite(n) ? n : null;
};

export function HomeWorkspace() {
  const t = useT();
  const router = useRouter();
  const [state, setState] = useState("");
  const [district, setDistrict] = useState("");
  const [lat, setLat] = useState("");
  const [lon, setLon] = useState("");
  // A lot chosen in search fills the site polygon (T-8); picking a point clears it.
  const [site, setSite] = useState<SitePolygon | null>(null);
  const [chosen, setChosen] = useState<SearchResult | null>(null);
  const [zoomTo, setZoomTo] = useState<SitePolygon | { type: "Point"; coordinates: LonLat } | null>(null);
  const [running, setRunning] = useState(false);
  const [errors, setErrors] = useState<Msg[]>([]);
  const latN = parse(lat);
  const lonN = parse(lon);
  const point: LonLat | null = latN !== null && lonN !== null && Math.abs(latN) <= 90 && Math.abs(lonN) <= 180 ? [lonN, latN] : null;
  const hasArea = state !== "" && district !== "";
  const hasLocation = point !== null || site !== null;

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
    // The search result knows its state and district.
    if (r.state) {
      setState(r.state);
      setDistrict(r.district ?? "");
    }
    setChosen(r);
  }

  function typeCoordinate(set: (v: string) => void, value: string) {
    set(value);
    setSite(null);
    setChosen(null);
  }

  function input(): AssessmentInput {
    return { state, district, ...(point ? { point } : {}), ...(site ? { site } : {}) };
  }

  async function vulnerability() {
    if (!hasArea || !hasLocation) return;
    setRunning(true);
    setErrors([]);
    const outcome = await runAssessment(input());
    if (!outcome.ok) {
      setRunning(false);
      return setErrors(outcome.errors);
    }
    router.push(`${localePath(t.locale, "/vulnerability")}?${refQuery(outcome.ref)}`);
  }

  function suitability() {
    const draft = encodeShareParam(input());
    router.push(localePath(t.locale, draft.ok ? `/suitability?a=${encodeURIComponent(draft.param)}` : "/suitability"));
  }

  const card = "flex w-full flex-col gap-1 rounded-xl border border-line bg-white p-4 text-left text-ink hover:border-teal hover:bg-[#F0FAFA] disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:border-line disabled:hover:bg-white";

  return (
    <main className="flex flex-1 flex-wrap items-stretch">
      <aside className="flex max-w-[460px] flex-[1_1_380px] flex-col gap-5 border-r border-line bg-white p-7">
        <div className="flex flex-col gap-1.5">
          <PageTitle>{t("ui.home.title")}</PageTitle>
          <p className="m-0 text-sm leading-normal text-muted">{t("ui.home.intro")}</p>
        </div>

        <section className="flex flex-col gap-3.5" aria-labelledby="step1">
          <Eyebrow as="h2" id="step1" className="m-0">{t("ui.home.step1")}</Eyebrow>
          <AdminAreaSelect state={state} district={district} onChange={(s, d) => { setState(s); setDistrict(d); }} />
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
          <button type="button" className={card} onClick={vulnerability} disabled={!hasArea || !hasLocation || running} aria-describedby={!hasArea || !hasLocation ? "need-location" : undefined}>
            <strong className="text-[15px]">{t(running ? "ui.home.running" : "ui.home.vulnerability_title")}</strong>
            <span className="text-[13px] leading-snug text-muted">{t("ui.home.vulnerability_desc")}</span>
          </button>
          {(!hasArea || !hasLocation) && <p id="need-location" className="m-0 text-xs text-muted">{t(!hasArea ? "ui.home.need_area" : "ui.home.need_location")}</p>}
          <button type="button" className={card} onClick={suitability}>
            <strong className="text-[15px]">{t("ui.home.suitability_title")}</strong>
            <span className="text-[13px] leading-snug text-muted">{t("ui.home.suitability_desc")}</span>
          </button>
          {errors.length > 0 && <Notice tone="warning" role="alert">{errors.map((e, i) => <span key={i} className="block">{t.msg(e)}</span>)}</Notice>}
        </section>

        <Notice><strong>{t("ui.home.coverage_label")}</strong> {t("ui.home.coverage_text")}</Notice>
      </aside>

      <section aria-label={t("ui.map.label")} className="relative min-h-[560px] flex-[999_1_560px] overflow-hidden bg-[#CFE6F2]">
        <SiteMap label={t("ui.map.label")} mode="point" overview point={point} onPointChange={pick} site={site} zoomTo={zoomTo} />
      </section>
    </main>
  );
}
