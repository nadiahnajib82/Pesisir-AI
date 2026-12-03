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

Responses carry `isDemo` and the dataset versions so the map can show the demo banner.
They are cached by the CDN for an hour; a pin change is a new deployment, which clears it.
Display shapes are never used for results: results and the report use `loadSiteContext`
on full-resolution geometry. The map itself (MapLibre, toggles, overview map) is T-17.
