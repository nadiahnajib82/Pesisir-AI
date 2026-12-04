"use client";

// Client-only MapLibre GL map (T-17). Loaded through SiteMap (next/dynamic, ssr: false).
//
// - Layer toggles from the T-6 layer routes; unavailable layers stay listed.
// - National/state overview of UPZP vulnerability (brief §6): coloured only by a verified
//   class level from the server, otherwise unclassified. No class is worked out here.
// - Point picking, and polygon draw / edit / clear with an instant area preview.
// No basemap tiles are fetched: the sea colour and the data layers are all that is drawn.

import "maplibre-gl/dist/maplibre-gl.css";

import { Map as MlMap, NavigationControl, setWorkerUrl, type GeoJSONSource, type MapLayerMouseEvent, type MapLayerTouchEvent, type MapMouseEvent } from "maplibre-gl";
import { useEffect, useEffectEvent, useMemo, useReducer, useRef, useState } from "react";

import { useT } from "@/components/i18n/I18nProvider";
import { Button, Notice, StatusPill } from "@/components/ui";
import { validateSitePolygon } from "@/lib/geo/validate";
import { M2_PER_HECTARE, polygonAreaM2 } from "@/lib/map/area";
import { boundsOf, type Bounds } from "@/lib/map/bounds";
import { drawReducer, initialDraw, previewPolygon, sitePolygon } from "@/lib/map/draw";
import { layerColour, MALAYSIA_VIEW, overviewColour, POINT_COLOUR, SEA_COLOUR, SITE_COLOUR } from "@/lib/map/style";
import type { OverviewFeature } from "@/lib/map/api";
import type { LonLat, SitePolygon } from "@/types";
import { DrawToolbar } from "./DrawToolbar";
import { LayerPanel } from "./LayerPanel";
import { Legend } from "./Legend";
import { useMapData } from "./useMapData";

export type MapMode = "view" | "point" | "draw";

export interface MapViewProps {
  /** Accessible name of the map. */
  label: string;
  mode?: MapMode;
  /** Show the UPZP vulnerability overview (national/state map). */
  overview?: boolean;
  /** Layer ids switched on at first, when pinned. */
  defaultLayers?: string[];
  point?: LonLat | null;
  onPointChange?: (point: LonLat) => void;
  onSiteChange?: (site: SitePolygon | null) => void;
  /** A site polygon set from outside the map (e.g. a lot chosen in search), shown as the site. */
  site?: SitePolygon | null;
  /** Zoom to this geometry whenever a new one is passed (e.g. a search result). */
  zoomTo?: SitePolygon | { type: "Point"; coordinates: LonLat } | null;
  /** Draw mode: put this polygon in the drawing tool, ready to edit, whenever a new one is passed. */
  loadSite?: SitePolygon | null;
  /**
   * Called with a PNG of the map each time it finishes drawing (MapLibre `idle`). The A4 report
   * prints this image, because a WebGL canvas does not print reliably.
   */
  onSnapshot?: (png: string) => void;
  /** Only the map: no layer panel, legend, tools or zoom buttons (the report draws its own legend). */
  bare?: boolean;
}

// MapLibre 6 looks for its worker next to its own module file, which the bundler does not
// emit. Point it at the worker shipped in the package, emitted by Turbopack as an asset.
setWorkerUrl(new URL("../../node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).href);

type FC = GeoJSON.FeatureCollection;
const EMPTY: FC = { type: "FeatureCollection", features: [] };
const POLYGONS = ["match", ["geometry-type"], ["Polygon", "MultiPolygon"], true, false] as const;
const LINES = ["match", ["geometry-type"], ["LineString", "MultiLineString"], true, false] as const;
const POINTS = ["match", ["geometry-type"], ["Point", "MultiPoint"], true, false] as const;
/** Two clicks closer than this (pixels) are one corner: the second click of a double-click. */
const SAME_CORNER_PX = 4;

function setData(map: MlMap, source: string, data: FC) {
  (map.getSource(source) as GeoJSONSource | undefined)?.setData(data);
}

function fit(map: MlMap, b: Bounds | null) {
  if (b) map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: 48, maxZoom: 14, duration: 0 });
}

const fmt = (n: number, locale: string, digits: number) => n.toLocaleString(locale === "ms" ? "ms-MY" : "en-MY", { minimumFractionDigits: digits, maximumFractionDigits: digits });

export function MapView({ label, mode = "view", overview: showOverviewProp = false, defaultLayers = [], point = null, onPointChange, onSiteChange, site = null, zoomTo = null, loadSite = null, onSnapshot, bare = false }: MapViewProps) {
  const t = useT();
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MlMap | null>(null);
  const [ready, setReady] = useState(false);
  const [draw, dispatch] = useReducer(drawReducer, initialDraw);
  const [visible, setVisible] = useState<Set<string>>(() => new Set(defaultLayers));
  const [overviewOn, setOverviewOn] = useState(showOverviewProp);
  const [selected, setSelected] = useState<OverviewFeature["properties"] | null>(null);
  const data = useMapData({ overview: showOverviewProp, initialLayers: defaultLayers });

  // ---- create the map once ----
  const onMapClick = useEffectEvent((e: MapMouseEvent) => {
    const map = mapRef.current;
    if (!map) return;
    const at: LonLat = [e.lngLat.lng, e.lngLat.lat];
    if (mode === "draw" && draw.mode === "drawing") {
      const last = draw.vertices.at(-1);
      if (last) {
        const p = map.project(last);
        if (Math.hypot(p.x - e.point.x, p.y - e.point.y) < SAME_CORNER_PX) return;
      }
      dispatch({ type: "add", at });
      return;
    }
    if (mode === "point") onPointChange?.(at);
    if (overviewOn && map.getLayer("overview-fill")) {
      const hit = map.queryRenderedFeatures(e.point, { layers: ["overview-fill"] })[0];
      const code = hit?.properties?.code as string | undefined;
      setSelected(data.overview?.features.find((f) => f.properties.code === code)?.properties ?? null);
    }
  });
  const onMapDblClick = useEffectEvent((e: MapMouseEvent) => {
    if (mode === "draw" && draw.mode === "drawing") {
      e.preventDefault();
      dispatch({ type: "finish" });
    }
  });
  const isEditing = useEffectEvent(() => draw.mode === "editing");
  const emitSnapshot = useEffectEvent((map: MlMap) => {
    if (!onSnapshot) return;
    try {
      onSnapshot(map.getCanvas().toDataURL("image/png"));
    } catch {
      // A tainted or lost canvas: the report prints its "map not available" note instead.
    }
  });

  useEffect(() => {
    const el = container.current;
    if (!el) return;
    const map = new MlMap({
      container: el,
      style: { version: 8, sources: {}, layers: [{ id: "sea", type: "background", paint: { "background-color": SEA_COLOUR } }] },
      center: MALAYSIA_VIEW.center,
      zoom: MALAYSIA_VIEW.zoom,
      attributionControl: false,
      doubleClickZoom: mode !== "draw",
      // Needed to read the drawn map back as an image for the printed report.
      canvasContextAttributes: { preserveDrawingBuffer: Boolean(onSnapshot) },
    });
    mapRef.current = map;
    if (!bare) map.addControl(new NavigationControl({ showCompass: false }), "top-right");
    map.on("idle", () => emitSnapshot(map));
    map.getCanvas().setAttribute("aria-label", label);

    map.on("load", () => {
      for (const id of ["overview", "site", "draw", "picked"]) map.addSource(id, { type: "geojson", data: EMPTY });
      map.addLayer({ id: "overview-fill", type: "fill", source: "overview", paint: { "fill-color": ["get", "colour"], "fill-opacity": 0.6 } });
      map.addLayer({ id: "overview-line", type: "line", source: "overview", paint: { "line-color": "#0B5CAD", "line-width": 1, "line-dasharray": [3, 2] } });
      map.addLayer({ id: "overview-selected", type: "line", source: "overview", filter: ["==", ["get", "code"], ""], paint: { "line-color": "#0B3B5C", "line-width": 3.5 } });
      map.addLayer({ id: "site-fill", type: "fill", source: "site", paint: { "fill-color": SITE_COLOUR, "fill-opacity": 0.25 } });
      map.addLayer({ id: "site-line", type: "line", source: "site", paint: { "line-color": SITE_COLOUR, "line-width": 3 } });
      map.addLayer({ id: "draw-fill", type: "fill", source: "draw", filter: POLYGONS as never, paint: { "fill-color": SITE_COLOUR, "fill-opacity": 0.25 } });
      map.addLayer({ id: "draw-line", type: "line", source: "draw", paint: { "line-color": SITE_COLOUR, "line-width": 3 } });
      map.addLayer({ id: "draw-vertex", type: "circle", source: "draw", filter: POINTS as never, paint: { "circle-radius": 6, "circle-color": "#fff", "circle-stroke-color": SITE_COLOUR, "circle-stroke-width": 3 } });
      map.addLayer({ id: "picked", type: "circle", source: "picked", paint: { "circle-radius": 8, "circle-color": POINT_COLOUR, "circle-stroke-color": "#fff", "circle-stroke-width": 3 } });
      setReady(true);
    });
    map.on("click", (e) => onMapClick(e));
    map.on("dblclick", (e) => onMapDblClick(e));

    // Edit: drag a corner (mouse or touch).
    const startDrag = (e: MapLayerMouseEvent | MapLayerTouchEvent, moveEvent: "mousemove" | "touchmove", endEvent: "mouseup" | "touchend") => {
      if (!isEditing()) return;
      const index = Number(e.features?.[0]?.properties?.index);
      if (!Number.isInteger(index)) return;
      e.preventDefault();
      map.dragPan.disable();
      const move = (ev: MapMouseEvent | MapLayerTouchEvent) => dispatch({ type: "move", index, to: [ev.lngLat.lng, ev.lngLat.lat] });
      map.on(moveEvent, move);
      map.once(endEvent, () => {
        map.off(moveEvent, move);
        map.dragPan.enable();
      });
    };
    map.on("mousedown", "draw-vertex", (e) => startDrag(e, "mousemove", "mouseup"));
    map.on("touchstart", "draw-vertex", (e) => startDrag(e, "touchmove", "touchend"));

    return () => {
      map.remove();
      mapRef.current = null;
      setReady(false);
    };
    // The map is created once; later prop changes are applied by the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- overview ----
  const overviewFc = useMemo<FC>(() => {
    if (!data.overview) return EMPTY;
    return {
      type: "FeatureCollection",
      features: data.overview.features.map((f) => ({
        type: "Feature",
        id: f.id,
        geometry: f.geometry as GeoJSON.Geometry,
        properties: { code: f.properties.code, colour: overviewColour(f.properties.ncviClass?.level) },
      })),
    };
  }, [data.overview]);

  const fittedOverview = useRef(false);
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    setData(map, "overview", overviewOn ? overviewFc : EMPTY);
    if (overviewOn && data.overview && !fittedOverview.current) {
      fittedOverview.current = true;
      fit(map, boundsOf(data.overview.features.map((f) => f.geometry)));
    }
  }, [ready, overviewOn, overviewFc, data.overview]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    map.setFilter("overview-selected", ["==", ["get", "code"], selected?.code ?? ""]);
  }, [ready, selected]);

  // ---- data layers ----
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    for (const [id, load] of Object.entries(data.loads)) {
      if (load.state !== "ready") continue;
      const src = `lyr-${id}`;
      const colour = layerColour(id);
      if (!map.getSource(src)) {
        map.addSource(src, { type: "geojson", data: load.data as unknown as FC });
        const before = map.getLayer("draw-fill") ? "draw-fill" : undefined;
        map.addLayer({ id: `${src}-fill`, type: "fill", source: src, filter: POLYGONS as never, paint: { "fill-color": colour, "fill-opacity": 0.3 } }, before);
        map.addLayer({ id: `${src}-line`, type: "line", source: src, filter: ["any", POLYGONS, LINES] as never, paint: { "line-color": colour, "line-width": 2 } }, before);
        map.addLayer({ id: `${src}-circle`, type: "circle", source: src, filter: POINTS as never, paint: { "circle-radius": 5, "circle-color": colour, "circle-stroke-color": "#fff", "circle-stroke-width": 1.5 } }, before);
      }
      const visibility = visible.has(id) ? "visible" : "none";
      for (const suffix of ["fill", "line", "circle"]) map.setLayoutProperty(`${src}-${suffix}`, "visibility", visibility);
    }
  }, [ready, data.loads, visible]);

  function toggleLayer(id: string, on: boolean) {
    setVisible((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
    if (on) data.loadLayer(id);
  }

  // ---- drawing ----
  const finished = useMemo(() => sitePolygon(draw), [draw]);
  const preview = useMemo(() => previewPolygon(draw), [draw]);
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const features: GeoJSON.Feature[] = [];
    const shape = finished ?? preview;
    if (shape) features.push({ type: "Feature", properties: {}, geometry: shape });
    else if (draw.vertices.length === 2) features.push({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: draw.vertices } });
    if (draw.mode !== "idle" || !draw.closed) {
      draw.vertices.forEach((v, index) => features.push({ type: "Feature", properties: { index }, geometry: { type: "Point", coordinates: v } }));
    }
    setData(map, "draw", { type: "FeatureCollection", features });
    map.getCanvas().style.cursor = draw.mode === "drawing" || mode === "point" ? "crosshair" : "";
  }, [ready, draw, finished, preview, mode]);

  // A polygon handed in from outside (lot, upload, share link) becomes the drawing, so it can be edited.
  useEffect(() => {
    if (mode === "draw" && loadSite) dispatch({ type: "load", site: loadSite });
  }, [mode, loadSite]);

  const notifySite = useEffectEvent((site: SitePolygon | null) => onSiteChange?.(site));
  useEffect(() => notifySite(finished), [finished]);

  // ---- site set from outside, and zooming to a result ----
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    setData(map, "site", site ? { type: "FeatureCollection", features: [{ type: "Feature", properties: {}, geometry: site }] } : EMPTY);
  }, [ready, site]);

  useEffect(() => {
    const map = mapRef.current;
    if (ready && map && zoomTo) fit(map, boundsOf([zoomTo]));
  }, [ready, zoomTo]);

  // ---- picked point ----
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    setData(map, "picked", point ? { type: "FeatureCollection", features: [{ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: point } }] } : EMPTY);
  }, [ready, point]);

  function onKeyDown(e: React.KeyboardEvent) {
    if (mode !== "draw") return;
    if (e.key === "Escape") dispatch({ type: "cancel" });
    else if (e.key === "Backspace" && draw.mode === "drawing") {
      e.preventDefault();
      dispatch({ type: "undo" });
    }
  }

  function zoomToData() {
    const map = mapRef.current;
    if (!map) return;
    const geoms: unknown[] = [];
    if (finished) geoms.push(finished);
    if (site) geoms.push(site);
    if (overviewOn && data.overview) geoms.push(...data.overview.features.map((f) => f.geometry));
    for (const id of visible) {
      const load = data.loads[id];
      if (load?.state === "ready") geoms.push(...load.data.features.map((f) => f.geometry));
    }
    fit(map, boundsOf(geoms));
  }

  // ---- derived display ----
  const shape = finished ?? preview;
  const areaM2 = shape ? polygonAreaM2(shape) : null;
  const check = finished ? validateSitePolygon(finished) : null;
  const visibleIds = (data.list?.layers ?? []).map((l) => l.layerId).filter((id) => visible.has(id));
  const isDemo = Boolean(data.list?.isDemo || data.overview?.isDemo);
  const levels = new Map<number, string>();
  let unclassified = false;
  for (const f of data.overview?.features ?? []) {
    const c = f.properties.ncviClass;
    if (c) levels.set(c.level, t.msg(c.label));
    else unclassified = true;
  }
  const truncated = visibleIds.some((id) => { const l = data.loads[id]; return l?.state === "ready" && l.data.truncated; });
  const unavailable = data.listFailed && (!showOverviewProp || data.overviewFailed);

  return (
    <div className="absolute inset-0" onKeyDown={onKeyDown}>
      {/* MapLibre makes its container position: relative, so it fills an absolute wrapper. */}
      <div className="absolute inset-0">
        <div ref={container} role="region" aria-label={label} className="h-full w-full" />
      </div>
      {bare ? null : (
      <>

      <div className="pointer-events-none absolute inset-x-3 top-3 flex flex-wrap items-start justify-between gap-3 pr-12">
        <details open className="card pointer-events-auto w-[260px] max-w-full px-4 py-3">
          <summary className="cursor-pointer text-[13px] font-semibold text-navy">{t("ui.map.layers")}</summary>
          <div className="mt-2">
            <LayerPanel
              layers={data.list?.layers ?? []}
              unavailable={data.list?.unavailable ?? []}
              visible={visible}
              loads={data.loads}
              onToggle={toggleLayer}
              overview={showOverviewProp ? { on: overviewOn, onToggle: setOverviewOn } : undefined}
            />
            <Button className="mt-2 w-full" onClick={zoomToData}>{t("ui.map.zoom_to_data")}</Button>
          </div>
        </details>
        {mode === "draw" && (
          <div className="flex flex-col items-start gap-2">
            <div className="pointer-events-auto"><DrawToolbar state={draw} dispatch={dispatch} /></div>
            {draw.mode === "drawing" && <p className="card pointer-events-none m-0 max-w-[360px] px-3 py-2 text-xs text-body">{t("ui.map.draw_hint")}</p>}
            {draw.mode === "editing" && <p className="card pointer-events-none m-0 max-w-[360px] px-3 py-2 text-xs text-body">{t("ui.map.edit_hint")}</p>}
          </div>
        )}
      </div>

      <div className="pointer-events-none absolute inset-x-3 bottom-3 flex flex-wrap items-end justify-between gap-3">
        <div className="card pointer-events-auto w-[260px] max-w-full px-4 py-3">
          <Legend
            overview={showOverviewProp && overviewOn ? { levels: [...levels].sort((a, b) => a[0] - b[0]).map(([level, l]) => ({ level, label: l || t("ui.map.class_n", { level }) })), unclassified } : null}
            layers={visibleIds}
            site={mode === "draw" || site !== null}
            point={mode === "point" && point !== null}
            isDemo={isDemo}
          />
        </div>

        <div className="pointer-events-auto flex max-w-[360px] flex-col gap-2" aria-live="polite">
          {unavailable && <Notice tone="warning">{t("ui.map.unavailable")}</Notice>}
          {truncated && <Notice>{t("ui.map.truncated")}</Notice>}
          {selected && (
            <div className="card flex flex-col gap-1 px-4 py-3 text-[13px]">
              <strong>{t("ui.map.selected_upzp", { name: `${selected.name} (${selected.code})` })}</strong>
              <span>{selected.ncvi === null ? t("ui.map.ncvi_missing") : t("ui.map.ncvi_value", { value: selected.ncvi })}</span>
              {selected.ncviClass ? <span>{t.msg(selected.ncviClass.label)}</span> : <StatusPill status="unknown" className="self-start">{t("ui.map.unclassified")}</StatusPill>}
              <span className="text-xs text-muted">{t("ui.vulnerability.upzp_scale")}</span>
            </div>
          )}
          {mode === "point" && point && (
            <div className="card px-4 py-2.5 text-[13px]">{t("ui.map.picked_point", { lat: point[1].toFixed(5), lon: point[0].toFixed(5) })}</div>
          )}
          {mode === "draw" && areaM2 !== null && (
            <div className={`card flex flex-col gap-1 px-4 py-3 text-[13px] ${check && !check.ok ? "border-[var(--color-no-fg)]" : ""}`}>
              <span className="flex flex-wrap items-baseline gap-x-2">
                <strong className="font-display text-xl text-navy">{t("ui.map.area", { ha: fmt(areaM2 / M2_PER_HECTARE, t.locale, 2) })}</strong>
                <span className="text-muted">{t("ui.map.area_m2", { m2: fmt(Math.round(areaM2), t.locale, 0) })}</span>
                <span className="text-muted">· {t("ui.map.vertices", { count: draw.vertices.length })}</span>
              </span>
              {check && (check.ok
                ? <StatusPill status="meets" className="self-start">{t("ui.map.valid")}</StatusPill>
                : (
                  <>
                    <StatusPill status="does_not_meet" className="self-start">{t("ui.map.invalid")}</StatusPill>
                    <ul className="m-0 pl-4 text-xs">{check.errors.map((m, i) => <li key={i}>{t.msg(m)}</li>)}</ul>
                  </>
                ))}
              <span className="text-[11px] text-muted">{t("ui.map.preview_note")}</span>
            </div>
          )}
        </div>
      </div>
      </>
      )}
    </div>
  );
}
