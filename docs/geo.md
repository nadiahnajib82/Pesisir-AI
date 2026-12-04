# Geo: site context and map layers (T-6)

Turns a point or a polygon into a `SiteContext` (ARCHITECTURE.md §7, §8.1) and serves the
map's layers. Two halves, so engines stay pure (P1):

| Part | Where | Database? |
|---|---|---|
| Geometry validation | [`lib/geo/validate.ts`](../lib/geo/validate.ts) | no |
| Context builder: query rows → `SiteContext` + `LayerFinding[]` | [`lib/geo/context.ts`](../lib/geo/context.ts) | no |
| Which layers to read, and how far to look | [`lib/geo/requests.ts`](../lib/geo/requests.ts) | no |
| UPZP overview (NCVI value + class) | [`lib/geo/overview.ts`](../lib/geo/overview.ts) | no |
| PostGIS queries for a site | [`lib/geo/queries/site.ts`](../lib/geo/queries/site.ts) (`loadSiteContext`) | yes, server only |
| PostGIS queries for map layers | [`lib/geo/queries/layers.ts`](../lib/geo/queries/layers.ts) | yes, server only |

Every query filters by the versions pinned in `data/active.json` and reads sealed versions only.

## Site context

```ts
const result = await loadSiteContext(getDb(), input, config.datasets, layerRequestsFromConfig(config));
if (!result.ok) /* result.errors: Msg[] — invalid geometry, no assessment */;
```

1. **Geometry.** A polygon (Module 2) is checked first: a single `Polygon`, closed rings,
   at least three distinct corners, valid WGS84 coordinates, no self-intersection, holes not
   crossing the shell. PostGIS `ST_IsValid` re-checks it. A point (Module 1) needs no polygon.
2. **Coverage.** The site must lie entirely inside the pinned pilot-area mask:
   `inSupportedArea` is `yes`, `no` (outside or partly outside) or `unknown` (no pilot mask pinned).
3. **Area.** `areaM2` is geodesic (`ST_Area(geom::geography)`); polygons only.
4. **Admin areas.** State, district and UPZP (for a polygon, the UPZP it overlaps most). The
   UPZP and its published NCVI go in `upzp`, and `spatialUnit` is `{ scale: 'upzp', id }` so a
   score is known to be inherited from UPZP scale. No UPZP found → `{ scale: 'site' }`.
5. **Overlays.** For every layer the config reads, the dataset's `overlay_op` decides `status`:

| `overlay_op` | `intersects` when |
|---|---|
| `intersects` | a feature touches or overlaps the site; `detail.areaM2` is the overlap (features counted once) |
| `within` | the site lies inside a feature |
| `contains` | the site contains a feature |
| `distance` | a feature lies within `detail.searchRadiusM`; `detail.distanceM` is the nearest |

`features` lists every feature touching the site or within the search radius, nearest first,
with its distance, overlap and attributes, so rules (T-12) and evaluators (T-11) can apply
their own distances and `where` conditions.

**Search radius** comes from config, never code: the largest `distanceM` of any rule trigger
on that layer (R-02 → 1000 m on `sensitive-ecosystems`, R-09 → 200 m on `erosion`). Layers
read only by DSI criteria or CVI parameters get 0 m until those configs declare distances (T-11).

**Unavailable, never clear.** A layer is `unavailable`, with a `reason` message key, when:

| Reason key | Meaning |
|---|---|
| `geo.layer.not_loaded` | no dataset has this layer id |
| `geo.layer.not_pinned` | a dataset has it, but no pinned, sealed version |
| `geo.layer.empty` | the pinned version has no features |
| `geo.layer.outside_coverage` | the site is not inside the pilot area |
| `geo.layer.coverage_unknown` | no pilot mask is pinned |
| `geo.layer.no_overlay_op` | the pinned dataset declares no overlay operation |

Datasets carry no coverage geometry yet, so "the layer does not cover the site" is
approximated by the pilot-area mask.

Other message keys: `geo.site.missing`, `geo.point.invalid_coordinate`,
`geo.polygon.{not_single_polygon, not_closed, too_few_vertices, self_intersection, rings_intersect, invalid_coordinate, invalid}`,
`geo.coverage.{outside_pilot_area, mask_unavailable}`, `geo.layers.{invalid_id, invalid_bbox, unavailable}`.
The English and Bahasa Melayu wording is added with the message catalogues (T-17).

## Map layers

| Route | Returns |
|---|---|
| `GET /api/layers` | the overlay layers the map can toggle (pinned, sealed), with dataset version, demo flag and attribute meanings; layers the config reads but that have no pinned version are listed in `unavailable` |
| `GET /api/layers/{layerId}?bbox=w,s,e,n` | one layer as GeoJSON, simplified for display (about 1 m), at most 5000 features (`truncated` if more); 404 when the layer has no pinned version, with reason `geo.layer.not_loaded` or `geo.layer.not_pinned` |
| `GET /api/overview` | every pinned UPZP with its published NCVI (`source: 'published'`) and `ncviClass`, which stays `null` until the methodology has verified class boundaries |
| `GET /api/admin-areas` | the pinned states with their districts, by name, for the location form (T-17); no geometry. The chosen names become `AssessmentInput.state` / `district` |

Responses carry `isDemo` and the dataset versions so the map can show the demo banner.
They are cached by the CDN for an hour; a pin change is a new deployment, which clears it.
Display shapes are never used for results: results and the report use `loadSiteContext`
on full-resolution geometry. The map itself (MapLibre, toggles, overview map) is T-17.

## Site boundary upload (T-7)

Instead of drawing the site, a user can upload its boundary. The upload returns the same
`SitePolygon` a drawn site produces, so it goes into `AssessmentInput.site` and everything
downstream (validation, `loadSiteContext`, the engines) treats it exactly like a drawn one.

| Part | Where | Database? |
|---|---|---|
| Readers, reprojection, checks | [`lib/geo/upload/`](../lib/geo/upload/index.ts) (`parseBoundaryUpload`) | no |
| Route | [`app/api/upload/route.ts`](../app/api/upload/route.ts) | no |

`POST /api/upload` takes `multipart/form-data` with one `file` field and answers
`{ site, format, sourceCrs }`, or `{ errors: Msg[] }` with status 400 (no file), 413 (too
large) or 422 (the file was read but cannot be used). Responses are `no-store`. The file is
parsed in memory and dropped; nothing is written to disk or the database.

**Formats.** GeoJSON (`.geojson`, `.json`: a FeatureCollection, a Feature or a bare geometry),
KML (`.kml`) and a zipped shapefile (`.zip` holding one `.shp`, with its `.prj`). Anything else,
including KMZ and a bare `.shp`, is refused.

**One polygon.** The file must hold exactly one feature, and that feature one polygon (holes
allowed). A MultiPolygon or KML MultiGeometry of a single part is unwrapped, since many tools
always write one; two or more parts, or two or more features, are refused.

**Limits.** Vercel Functions accept a request body of at most 4.5 MB, so the file is capped at
4 MB (the rest is room for the multipart envelope) and the route stops reading the body once it
passes 4.5 MB, whatever `Content-Length` says. A boundary may have at most 5000 vertices. Inside
a zip only the `.shp` and `.prj` are unpacked, at most 16 MB together. Values are in
[`lib/geo/upload/limits.ts`](../lib/geo/upload/limits.ts). Rate limiting is T-20 (a TODO marks
the route).

**CRS.** Every upload ends in EPSG:4326.

| Source | CRS |
|---|---|
| KML | always WGS84 |
| GeoJSON with no `crs` member | WGS84 (RFC 7946); projected-looking coordinates give `upload.crs.missing` |
| GeoJSON with a legacy `crs` member | EPSG:4326, CRS84, 4742 (GDM2000), 3857, 3375 (GDM2000 Peninsula RSO), 32647–32650 (UTM 47N–50N); other codes give `upload.crs.unsupported` |
| Shapefile `.prj` | any WKT proj4js reads, plus the ESRI "Rectified Skew Orthomorphic" form ArcGIS and QGIS write for the Malaysian RSO grids |
| Shapefile without `.prj` | accepted only if every coordinate is a valid longitude/latitude, otherwise `upload.crs.missing` |

**Same boundary, same polygon.** Positions are made 2D, repeated consecutive vertices are
dropped, and rings are oriented as RFC 7946 asks (outer anticlockwise, holes clockwise). WGS84
input keeps its numbers exactly. Tests use Demo Site A's boundary in every format
(`tests/fixtures/upload/`, regenerated by `make.ts`) and check they give one identical polygon,
the RSO copies the same to within a micrometre, and the same site context in PostGIS as the
drawn polygon (`tests/db/upload.test.ts`).

**Message keys** (English and Bahasa Melayu wording in `messages/en.json` and `messages/ms.json`): `upload.file.missing`,
`upload.file.multiple {count}`, `upload.file.empty`, `upload.too_large {maxMb}`,
`upload.unsupported_type`, `upload.shapefile.not_zipped`, `upload.unreadable {format}`,
`upload.no_polygon`, `upload.not_polygon {type}`, `upload.multiple_features {count}`,
`upload.multi_part {parts}`, `upload.too_many_vertices {max, count}`,
`upload.invalid_coordinates`, `upload.zip.no_shapefile`, `upload.zip.multiple_shapefiles {count}`,
`upload.zip.too_large`, `upload.crs.missing`, `upload.crs.unsupported {crs}`. After those
checks the polygon goes through `validateSitePolygon`, so the `geo.polygon.*` keys above apply too.

## Place and lot search (T-8)

`GET /api/search?q=…` behind "Search place or lot" on the home screen
([`app/api/search/route.ts`](../app/api/search/route.ts)). Query in
[`lib/geo/queries/search.ts`](../lib/geo/queries/search.ts) (server only); parsing, result
shapes and mapping in [`lib/geo/search.ts`](../lib/geo/search.ts) (pure, also used by the
browser); search box in [`components/location/PlaceLotSearch.tsx`](../components/location/PlaceLotSearch.tsx).

- **Matching.** `pg_trgm` in Postgres, no geocoding service (P8). A place name or lot number
  matches when the text is a case-insensitive substring of it, or when trigram word similarity
  reaches Postgres's `pg_trgm.word_similarity_threshold` (default 0.6), so small typos match.
  Both conditions can use the trigram GIN indexes from T-2.
- **Ranking.** Inside the pilot area first, then names starting with the text, then substring
  matches, then word similarity. At most 8 results (`SEARCH_LIMIT`); lots are licensed data and
  are only returned a few per query.
- **Pins.** Only the pinned, sealed versions of `places`, `lots` and the pilot mask are read.
- **Coverage.** Each result carries `inPilotArea`: `yes`, `no` (listed last, shown with the
  coverage limitation and cannot be chosen) or `unknown` (no pilot mask pinned; never assumed).
- **Results.** A place returns a point (`ST_PointOnSurface`); choosing it sets the point. A lot
  returns its boundary as a `SitePolygon` after `validateSitePolygon`; choosing it fills the site
  polygon. A lot with several parts, or an invalid boundary, returns `site: null` with the
  reason in `siteErrors` and cannot be chosen.
- **Input.** 2–64 characters after trimming (`search.query.too_short {min}`,
  `search.query.too_long {max}`, `search.query.invalid`); LIKE wildcards are taken literally.
  Database failure → 503 `search.unavailable`.
- **Speed.** The box waits 250 ms after the last keystroke and cancels stale requests. Responses
  may be kept by the CDN for an hour, like the layer routes, because results change only when a
  deployment moves a pin. Rate limiting is T-20 (a TODO marks the route).
- **Data.** Works on the demo `place-names` and `cadastral-lots` datasets (T-5); real cadastral
  data awaits the custodian (PTG / JUPEM, to confirm; T-21). Tests: `tests/unit/geo/search*.test.ts`,
  `tests/components/PlaceLotSearch.test.tsx`, `tests/db/search.test.ts`.
