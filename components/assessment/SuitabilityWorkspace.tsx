"use client";

// Development site form (T-17): draw, upload or edit the site polygon, choose the development type
// and activities, and run the assessment. The form starts from `?a=` when there is one: the
// location chosen on the home screen, or the inputs of a result being edited.

import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useRef, useState } from "react";

import { useT } from "@/components/i18n/I18nProvider";
import { AdminAreaSelect } from "@/components/location/AdminAreaSelect";
import { SiteMap } from "@/components/map/SiteMap";
import { Button, ButtonLink, Card, Eyebrow, Notice } from "@/components/ui";
import { apiErrorMessage } from "@/lib/api/client";
import { decodeDraftParam } from "@/lib/assessment/input";
import { refQuery, runAssessment } from "@/lib/client/assessment-store";
import { localePath } from "@/lib/i18n/locales";
import { formatHectares, formatLatLon, formatNumber } from "@/lib/i18n/numbers";
import { editableRing } from "@/lib/map/draw";
import { polygonAreaM2 } from "@/lib/map/area";
import { DEVELOPMENT_TYPES, type AssessmentInput, type DevelopmentType, type Msg, type SitePolygon } from "@/types";

/** Activity ids the DSI config and rules read (data/dsi, data/rules). */
export const ACTIVITY_IDS = ["building_near_shoreline", "coastal_engineering_works", "land_reclamation", "dredging", "drainage_outfall", "mangrove_clearing"] as const;

type Upload = { status: "idle" } | { status: "uploading" } | { status: "done"; format: string; sourceCrs: string } | { status: "failed"; errors: Msg[] };

export function SuitabilityWorkspace() {
  const t = useT();
  const router = useRouter();
  const params = useSearchParams();
  const draft = useMemo(() => decodeDraftParam(params.get("a")) ?? {}, [params]);

  const [state, setState] = useState(draft.state ?? "");
  const [district, setDistrict] = useState(draft.district ?? "");
  const [site, setSite] = useState<SitePolygon | null>(draft.site ?? null);
  // A polygon handed to the map to edit (from the link or an upload). Polygons with holes are shown, not edited.
  const [loadSite, setLoadSite] = useState<SitePolygon | null>(draft.site && editableRing(draft.site) ? draft.site : null);
  const [fixedSite, setFixedSite] = useState<SitePolygon | null>(draft.site && !editableRing(draft.site) ? draft.site : null);
  const [developmentType, setDevelopmentType] = useState<DevelopmentType | null>(draft.developmentType ?? null);
  const [activities, setActivities] = useState<string[]>(draft.activities ?? []);
  const [notes, setNotes] = useState("");
  const [upload, setUpload] = useState<Upload>({ status: "idle" });
  const [running, setRunning] = useState(false);
  const [errors, setErrors] = useState<Msg[]>([]);
  const [tried, setTried] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const zoomTo = useMemo(() => draft.site ?? (draft.point ? { type: "Point" as const, coordinates: draft.point } : null), [draft]);
  const current = fixedSite ?? site;
  const areaM2 = current ? polygonAreaM2(current) : null;
  const missing: string[] = [];
  if (!state || !district) missing.push("ui.suitability.need_area");
  if (!current) missing.push("ui.suitability.need_site");
  if (!developmentType) missing.push("ui.suitability.need_type");

  function applySite(next: SitePolygon) {
    if (editableRing(next)) {
      setFixedSite(null);
      setLoadSite(next);
    } else {
      setLoadSite(null);
      setFixedSite(next);
    }
    setSite(next);
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    setUpload({ status: "uploading" });
    const body = new FormData();
    body.append("file", file);
    try {
      const res = await fetch("/api/upload", { method: "POST", body });
      const json: unknown = await res.json().catch(() => null);
      if (!res.ok) {
        const list = json && typeof json === "object" && Array.isArray((json as { errors?: unknown }).errors) ? ((json as { errors: Msg[] }).errors) : null;
        return setUpload({ status: "failed", errors: res.status !== 429 && list?.length ? list : [apiErrorMessage(res.status, json) ?? { key: "upload.unreadable" }] });
      }
      const ok = json as { site: SitePolygon; format: string; sourceCrs: string };
      applySite(ok.site);
      setUpload({ status: "done", format: ok.format, sourceCrs: ok.sourceCrs });
    } catch {
      setUpload({ status: "failed", errors: [{ key: "upload.unreadable" }] });
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function run() {
    setTried(true);
    if (missing.length > 0 || !current || !developmentType) return;
    setRunning(true);
    setErrors([]);
    const input: AssessmentInput = {
      state,
      district,
      ...(draft.point ? { point: draft.point } : {}),
      site: current,
      developmentType,
      // Always sent: the reader was asked, so an empty list means "none" rather than "unknown".
      activities,
      ...(notes.trim() ? { notes: notes.trim() } : {}),
    };
    const outcome = await runAssessment(input);
    if (!outcome.ok) {
      setRunning(false);
      return setErrors(outcome.errors);
    }
    router.push(`${localePath(t.locale, "/results")}?${refQuery(outcome.ref)}`);
  }

  return (
    <main className="flex flex-1 flex-wrap items-stretch">
      <section aria-label={t("ui.map.draw_label")} className="relative min-h-[560px] flex-[999_1_560px] overflow-hidden bg-[#CFE6F2]">
        <SiteMap
          label={t("ui.map.draw_label")}
          mode="draw"
          defaultLayers={["setback-zone", "erosion"]}
          onSiteChange={(s) => { if (!fixedSite) setSite(s); }}
          loadSite={loadSite}
          site={fixedSite}
          point={draft.point ?? null}
          zoomTo={zoomTo}
        />
      </section>

      <aside className="flex max-w-[520px] flex-[1_1_420px] flex-col gap-5 border-l border-line bg-white p-6">
        <div className="flex flex-col gap-1.5">
          <Eyebrow>{t("ui.suitability.step")}</Eyebrow>
          <h1 className="m-0 font-display text-[26px] font-semibold text-navy">{t("ui.suitability.title")}</h1>
        </div>

        <AdminAreaSelect state={state} district={district} onChange={(s, d) => { setState(s); setDistrict(d); }} />

        <div className="grid grid-cols-2 gap-3">
          <Card tone="panel" className="p-3.5" aria-live="polite">
            <Eyebrow as="div">{t("ui.suitability.site_area")}</Eyebrow>
            {areaM2 === null ? (
              <div className="text-sm text-muted">{t("ui.suitability.no_polygon")}</div>
            ) : (
              <>
                <div className="font-display text-2xl font-bold text-navy">{t("ui.map.area", { ha: formatHectares(areaM2, t.locale) })}</div>
                <div className="text-xs text-muted">{t("ui.suitability.from_polygon", { m2: formatNumber(Math.round(areaM2), t.locale, 0) })}</div>
              </>
            )}
          </Card>
          <Card tone="panel" className="p-3.5">
            <Eyebrow as="div">{t("ui.suitability.location")}</Eyebrow>
            <div className="text-sm font-semibold">{district || t("ui.suitability.no_district")}</div>
            <div className="text-xs text-muted">{[state, draft.point ? formatLatLon(draft.point) : null].filter(Boolean).join(" · ")}</div>
          </Card>
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={() => fileRef.current?.click()} disabled={upload.status === "uploading"}>{t(upload.status === "uploading" ? "ui.suitability.uploading" : "ui.map.upload")}</Button>
            {fixedSite && <Button onClick={() => { setFixedSite(null); setSite(null); }}>{t("ui.suitability.remove_boundary")}</Button>}
            <input ref={fileRef} type="file" accept=".geojson,.json,.kml,.zip,application/geo+json,application/vnd.google-earth.kml+xml,application/zip" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => onFile(e.target.files?.[0])} />
          </div>
          <span className="text-xs text-muted">{t("ui.suitability.upload_hint")}</span>
          <div aria-live="polite">
            {upload.status === "done" && <Notice tone="success" role="status">{t("ui.suitability.upload_done", { format: upload.format, crs: upload.sourceCrs })}</Notice>}
            {upload.status === "failed" && <Notice tone="warning" role="alert">{upload.errors.map((e, i) => <span key={i} className="block">{t.msg(e)}</span>)}</Notice>}
            {fixedSite && <Notice role="status">{t("ui.suitability.holes_note")}</Notice>}
          </div>
        </div>

        <fieldset className="m-0 flex flex-col gap-2.5 border-0 p-0">
          <Eyebrow as="legend" className="mb-2.5 p-0">{t("ui.suitability.development_type")}</Eyebrow>
          <div className="flex flex-wrap gap-2">
            {DEVELOPMENT_TYPES.map((d) => (
              <label key={d} className="relative inline-flex">
                <input type="radio" name="devtype" value={d} checked={developmentType === d} onChange={() => setDevelopmentType(d)} className="peer absolute inset-0 m-0 opacity-0" />
                <span className="inline-flex min-h-10 items-center rounded-full border border-[#B9CCD8] bg-white px-3.5 text-[13px] font-medium peer-checked:border-navy peer-checked:bg-navy peer-checked:text-white peer-focus-visible:outline-3 peer-focus-visible:outline-[#7CC4E8]">{t(`development_type.${d}`)}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="m-0 flex flex-col gap-0.5 border-0 p-0">
          <Eyebrow as="legend" className="mb-2 p-0">{t("ui.suitability.activities")}</Eyebrow>
          {ACTIVITY_IDS.map((id) => (
            <label key={id} className="flex min-h-9 items-center gap-2.5 text-sm">
              <input
                type="checkbox"
                name="activities"
                value={id}
                checked={activities.includes(id)}
                onChange={(e) => setActivities((list) => (e.target.checked ? [...list, id] : list.filter((a) => a !== id)))}
                className="h-4.5 w-4.5 accent-teal"
              />
              {t(`activity.${id}`)}
            </label>
          ))}
        </fieldset>

        <label className="field">
          {t("ui.suitability.notes")}
          <textarea placeholder={t("ui.suitability.notes_placeholder")} value={notes} maxLength={2000} onChange={(e) => setNotes(e.target.value)} />
        </label>

        <Notice>{t("ui.suitability.reuse_notice")}</Notice>

        <div aria-live="polite">
          {tried && missing.length > 0 && <Notice tone="warning" role="alert">{missing.map((k) => <span key={k} className="block">{t(k)}</span>)}</Notice>}
          {errors.length > 0 && <Notice tone="warning" role="alert">{errors.map((e, i) => <span key={i} className="block">{t.msg(e)}</span>)}</Notice>}
        </div>

        <div className="mt-auto flex flex-wrap gap-2.5">
          <Button variant="primary" className="flex-1" onClick={run} disabled={running}>{t(running ? "ui.suitability.running" : "ui.suitability.run")}</Button>
          <ButtonLink href={localePath(t.locale, "/")}>{t("ui.common.back")}</ButtonLink>
        </div>
      </aside>
    </main>
  );
}
