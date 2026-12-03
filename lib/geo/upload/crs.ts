// Coordinate reference systems for uploaded boundaries (T-7): every upload ends in EPSG:4326.
//
// A shapefile's .prj is WKT, which proj4js reads directly, so any CRS a GIS package writes
// there works. GeoJSON can only name a CRS by EPSG code (the legacy `crs` member), and proj4js
// knows few codes on its own, so those below are registered: WGS84, Web Mercator, and the
// systems Malaysian survey and planning data use. Any other code is refused with a clear
// message instead of being guessed.

import proj4 from 'proj4';

import { isLonLat } from '../validate';
import { UploadError } from './errors';

/** Where the CRS of an upload comes from. */
export type CrsSource =
  | { kind: 'wgs84' } // KML: EPSG:4326 by definition
  | { kind: 'epsg'; code: string } // GeoJSON `crs` member, as `EPSG:<n>`
  | { kind: 'wkt'; text: string } // shapefile .prj
  | { kind: 'none' }; // GeoJSON without a `crs` member, shapefile without a .prj: degrees or refused

const WGS84 = 'EPSG:4326';

/** proj4 definitions, from the EPSG registry, for the codes GeoJSON uploads may declare. */
const EPSG_DEFS: Record<string, string> = {
  'EPSG:4326': '+proj=longlat +datum=WGS84 +no_defs',
  'EPSG:3857':
    '+proj=merc +a=6378137 +b=6378137 +lat_ts=0 +lon_0=0 +x_0=0 +y_0=0 +k=1 +units=m +nadgrids=@null +wktext +no_defs',
  // GDM2000 geographic (Malaysia's datum since 2000; GRS80, coincides with WGS84 at this scale)
  'EPSG:4742': '+proj=longlat +ellps=GRS80 +no_defs',
  // GDM2000 / Peninsula RSO (same definition the import pipeline's PostGIS round trip checks, T-4)
  'EPSG:3375':
    '+proj=omerc +lat_0=4 +lonc=102.25 +alpha=323.0257964666666 +k=0.99984 +x_0=804671 +y_0=0 +no_uoff +gamma=323.1301023611111 +ellps=GRS80 +units=m +no_defs',
  // WGS84 / UTM zones 47N–50N (Peninsular Malaysia, Sabah, Sarawak)
  'EPSG:32647': '+proj=utm +zone=47 +datum=WGS84 +units=m +no_defs',
  'EPSG:32648': '+proj=utm +zone=48 +datum=WGS84 +units=m +no_defs',
  'EPSG:32649': '+proj=utm +zone=49 +datum=WGS84 +units=m +no_defs',
  'EPSG:32650': '+proj=utm +zone=50 +datum=WGS84 +units=m +no_defs',
};

/** `EPSG:<code>` from the names GeoJSON files use for a CRS, or undefined if unrecognised. */
export function epsgFromCrsName(name: string): string | undefined {
  if (/^urn:ogc:def:crs:OGC:(1\.3:)?CRS84$/i.test(name.trim())) return WGS84;
  const m = /^(?:urn:ogc:def:crs:EPSG:[\d.]*:|EPSG:)(\d+)$/i.exec(name.trim());
  return m ? `EPSG:${m[1]}` : undefined;
}

/** The CRS's own name from a WKT string, for messages (e.g. `GDM_2000_Peninsula_RSO`). */
export function wktName(wkt: string): string {
  const m = /^\s*(?:PROJCS|GEOGCS|PROJCRS|GEOGCRS|GEODCRS)\s*\[\s*"([^"]{1,80})"/i.exec(wkt);
  return m ? m[1]! : 'WKT';
}

type Transform = (p: [number, number]) => [number, number];

/** Coordinates already in EPSG:4326: kept exactly as written. */
const identity: Transform = (p) => p;

/** A function taking source coordinates to WGS84 [lon, lat], and the CRS name to report. */
export function toWgs84(crs: CrsSource, positions: [number, number][]): { transform: Transform; sourceCrs: string } {
  switch (crs.kind) {
    case 'wgs84':
      return { transform: identity, sourceCrs: WGS84 };
    case 'none':
      // No .prj: only accept coordinates that can only be degrees. A projected file without its
      // .prj would otherwise land somewhere else entirely.
      if (positions.every((p) => isLonLat(p))) return { transform: identity, sourceCrs: WGS84 };
      throw new UploadError('upload.crs.missing');
    case 'epsg': {
      if (crs.code === WGS84) return { transform: identity, sourceCrs: WGS84 };
      const def = EPSG_DEFS[crs.code];
      if (!def) throw new UploadError('upload.crs.unsupported', { crs: crs.code });
      return { transform: converter(def, crs.code), sourceCrs: crs.code };
    }
    case 'wkt': {
      const transform = converter(esriRsoToProj4(crs.text) ?? crs.text, wktName(crs.text));
      return { transform, sourceCrs: transform === identity ? WGS84 : wktName(crs.text) };
    }
  }
}

const wktParam = (wkt: string, name: string): number | undefined => {
  const m = new RegExp(`PARAMETER\\s*\\[\\s*"${name}"\\s*,\\s*(-?[\\d.]+(?:e-?\\d+)?)\\s*\\]`, 'i').exec(wkt);
  return m ? Number(m[1]) : undefined;
};

/**
 * ArcGIS (and QGIS, which writes ESRI WKT) describe the Malaysian RSO grids (GDM2000 / Peninsula
 * RSO, East Malaysia BRSO, Kertau RSO) as "Rectified_Skew_Orthomorphic_Natural_Origin" or
 * "…_Center" with an XY_Plane_Rotation, which proj4js cannot read. That is EPSG's Hotine Oblique
 * Mercator (variant A for natural origin, B for centre) with the rotation as its rectified grid
 * angle, so it is rewritten as the equivalent proj4 `omerc` string. Undefined for any other WKT.
 */
export function esriRsoToProj4(wkt: string): string | undefined {
  const proj = /PROJECTION\s*\[\s*"Rectified_Skew_Orthomorphic_(Natural_Origin|Center)"\s*\]/i.exec(wkt);
  const spheroid = /SPHEROID\s*\[\s*"[^"]*"\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*\]/i.exec(wkt);
  if (!proj || !spheroid) return undefined;
  const p = {
    lat0: wktParam(wkt, 'Latitude_Of_Center'),
    lonc: wktParam(wkt, 'Longitude_Of_Center'),
    alpha: wktParam(wkt, 'Azimuth'),
    gamma: wktParam(wkt, 'XY_Plane_Rotation'),
    k: wktParam(wkt, 'Scale_Factor'),
    x0: wktParam(wkt, 'False_Easting'),
    y0: wktParam(wkt, 'False_Northing'),
  };
  if (Object.values(p).some((v) => v === undefined || !Number.isFinite(v))) return undefined;
  const unit = /UNIT\s*\[\s*"[^"]*"\s*,\s*([\d.]+)\s*\]\s*\]\s*$/i.exec(wkt);
  return [
    '+proj=omerc',
    `+lat_0=${p.lat0} +lonc=${p.lonc} +alpha=${p.alpha} +gamma=${p.gamma} +k=${p.k} +x_0=${p.x0} +y_0=${p.y0}`,
    proj[1]!.toLowerCase() === 'natural_origin' ? '+no_uoff' : '',
    `+a=${spheroid[1]} +rf=${spheroid[2]}`,
    `+to_meter=${unit ? Number(unit[1]) : 1}`,
    '+no_defs',
  ]
    .filter(Boolean)
    .join(' ');
}

/** proj4js's datum type for WGS84 (PJD_WGS84). */
const PJD_WGS84 = 4;

function converter(def: string, name: string): Transform {
  let conv: proj4.Converter;
  try {
    const source = proj4.Proj(def) as proj4.ProjectionDefinition & { datum?: { datum_type?: number }; from_greenwich?: number };
    // Already WGS84 longitude/latitude (e.g. a .prj for EPSG:4326): keep the numbers as written,
    // so the same boundary gives exactly the same polygon in every format.
    if (source.projName === 'longlat' && source.datum?.datum_type === PJD_WGS84 && !source.from_greenwich) return identity;
    conv = proj4(def, EPSG_DEFS[WGS84]!);
  } catch {
    throw new UploadError('upload.crs.unsupported', { crs: name });
  }
  return (p) => {
    const out = conv.forward(p) as number[];
    return [out[0]!, out[1]!];
  };
}
