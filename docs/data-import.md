# Importing a dataset (T-4)

`npm run db:import` loads one version of an agency dataset (shapefile, GeoJSON or CSV)
into Neon. Each run either creates a new, **sealed** (immutable) dataset version or fails
and writes nothing. A new version **does not go live** until `data/active.json` pins it in
a reviewed pull request (ARCHITECTURE.md §9.1a).

## Steps

1. **Get the files** from the custodian. For a shapefile you need the `.shp`, `.shx` and
   `.dbf`; keep the `.prj` (and `.cpg`, if any) next to them. Do **not** commit licensed
   agency data to git: keep it in the shared data folder and only commit the manifest.
2. **Find the source CRS.** Open the `.prj`, or ask the custodian. Common ones:

   | CRS | Code |
   |---|---|
   | WGS84 longitude/latitude | `EPSG:4326` |
   | GDM2000 / Peninsula RSO | `EPSG:3375` |
   | GDM2000 / East Malaysia BRSO | `EPSG:3376` |
   | Kertau (RSO) / RSO Malaya (m) | `EPSG:3168` |
   | GDM2000 state Cassini grids (e.g. Terengganu) | the state's EPSG code, check the `.prj` |

3. **Write a manifest** (`<dataset>-<version>.json`) next to the files. Every field is
   required, with no defaults; write `null` or `[]` where a field does not apply. Example:
   [`tests/fixtures/import/rso-sample/manifest.json`](../tests/fixtures/import/rso-sample/manifest.json).
4. **Dry run** against your own Neon branch. This checks everything, then rolls back:

   ```bash
   npm run db:import -- path/to/manifest.json --dry-run
   ```

5. **Read the report.** It lists the feature count, the extent in longitude/latitude,
   every repaired geometry (why it was invalid and how much its area changed) and any
   warnings. Check the extent is where you expect the data to be.
6. **Import for real.** Drop `--dry-run`, and add `--report report.json` to keep the
   report for the pull request. Importing into the production database also needs
   `--production`. A `--dry-run` against production is allowed without it, because it saves
   nothing (it loads inside a transaction and rolls back). It does briefly lock the
   `datasets` table, so prefer your own branch for repeated trial runs.
7. **Make it live:** open a pull request that adds `"<dataset id>": "<version>"` to
   `data.datasets` in `data/active.json`, with the report attached. Until it merges, every
   result keeps using the previously pinned version.

## The manifest

```jsonc
{
  "dataset": {                        // one row of the `datasets` table (ARCHITECTURE.md §9.1)
    "id": "setback-zone",             // stays the same across versions
    "version": "2026.1",              // new for every import; an existing version is refused
    "title": "…", "custodian": "…", "coverage": "…", "scale": "…", "licence": "…",
    "published": "2026-03-31",        // or null
    "sourceCrs": "EPSG:3375",         // CRS of the files, not of the database
    "limitations": ["…"],
    "status": "draft",                // draft until verified (T-21)
    "isDemo": false,
    "layerId": "setback-zone",        // map layers only; null for admin areas, places, lots
    "overlayOp": "intersects",        // intersects | within | distance | contains; null if not a layer
    "usedBy": { "cviParameters": [], "dsiCriteria": ["coastal_setback"], "ruleTriggers": ["R-01"] },
    "attributeMap": [                 // the attributes engines read; nothing else is stored
      { "attribute": "ZON", "meaning": "Setback zone class", "unit": "m" }
    ]
  },
  "source": { "format": "shapefile", "path": "setback.shp" },
  // or { "format": "geojson", "path": "x.geojson" }
  // or { "format": "csv", "path": "x.csv", "geometry": { "x": "lon", "y": "lat" } }   (or { "wkt": "geom" })
  "target": { "table": "layer_features" },
  "invalidGeometry": "fix",           // optional: fix (default) or reject
  "bounds": [98, 0, 120, 8]           // optional: [west, south, east, north]; default is Malaysia
}
```

Other targets map source attributes to columns. A value is either a source attribute
name, or `{ "value": … }` for a constant:

```jsonc
{ "table": "admin_areas", "level": { "value": "upzp" }, "code": "KOD_UPZP", "name": "NAMA_UPZP",
  "parentCode": "KOD_DAERAH", "ncviValue": "NCVI", "ncviReference": { "value": "RFZPPN-2 Jilid 2" } }
{ "table": "places", "name": "NAMA", "kind": { "value": "village" }, "state": "NEGERI", "district": "DAERAH" }
{ "table": "lots", "lotNo": "NO_LOT", "mukim": "MUKIM", "state": "NEGERI", "district": "DAERAH" }
```

## What the importer checks

The import is refused, and nothing is written, if:

- any dataset field is missing or invalid. A map layer must have a `layerId`, an
  `overlayOp` and at least one consumer in `usedBy`;
- an `attributeMap` attribute or a mapped field is not in the source;
- the dataset version already exists (versions are immutable; import a correction as a
  new version);
- `sourceCrs` is unknown to PostGIS, or contradicts the `.prj` (projected vs geographic)
  or a GeoJSON file's declared CRS;
- a feature has no geometry, an unsupported type, or a geometry PostGIS cannot read.
  Features are never dropped, because a missing polygon could make a constraint look clear;
- a geometry is invalid and cannot be repaired, or `invalidGeometry` is `reject`;
- after reprojection, any feature falls outside `bounds`. This catches a wrong `sourceCrs`;
- admin areas or lots that are not polygons, or duplicate admin area codes, or an NCVI
  value that is not a number, is not on a UPZP, or has no reference.

`usedBy` ids that no config file in `data/` defines yet produce a **warning**, not an
error, because the config that uses a new layer often arrives in the same pull request
as the pin.

## How it works

Code: [`scripts/db-import.ts`](../scripts/db-import.ts) (command) and
[`scripts/import/`](../scripts/import) (manifest, readers, mapping, loading).
Reprojection and geometry repair run in PostGIS (`ST_Transform`, `ST_MakeValid`) inside a
single transaction. The importer inserts the `datasets` row, loads the features, then sets
`sealed_at`; the T-2 triggers keep the version immutable from then on.

Tests: `tests/unit/import-pipeline.test.ts` (no database) and `tests/db/import.test.ts`.
The database test imports a sample shapefile in GDM2000 / Peninsula RSO. The shapefile was
projected with proj4js (`tests/fixtures/import/rso-sample/make.ts`), and the test checks
that PostGIS brings it back to within about 1 cm of the original coordinates.
