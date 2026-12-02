# T-7 · Site boundary upload

**Labels:** `backend` `geo` · **GitHub issue:** [#7](https://github.com/nadiahnajib82/Pesisir-AI/issues/7) · **Index:** [all tickets](README.md)

## Summary
Let users upload a site boundary instead of drawing it ("Upload boundary" on the suitability screen).

## Scope
- Accept GeoJSON, KML and zipped shapefile
- **File size cap** that fits within Vercel's request body limit (to confirm against current Vercel limits), plus a vertex limit; reject other file types
- Reproject to EPSG:4326 when the file declares another CRS
- Reject multi-part or multiple features with a clear message
- Pass the result through [T-6](T-06-geo-site-context-and-map-layers.md) validation and return it as the site polygon
- Uploaded files are not stored after processing
- Rate limited ([T-20](T-20-public-api-protection-limits-and-monitoring.md))

## Acceptance criteria
- [ ] Each supported format produces the same polygon for the same boundary
- [ ] Invalid, oversized or multi-part files give a clear, translatable error
- [ ] Uploaded site behaves exactly like a drawn one downstream

## Depends on
[T-6](T-06-geo-site-context-and-map-layers.md)
