// Upload limits for a site boundary file (T-7). Safety limits for the route, not methodology
// values, so they live here rather than in data/ (like the map layer's feature cap in T-6).

/**
 * Vercel Functions accept a request body of at most 4.5 MB (vercel.com/docs/functions/limitations,
 * checked 2026-12-03). The whole multipart request must fit, so the file itself is capped at 4 MB,
 * leaving room for the form's boundaries and headers.
 */
export const MAX_REQUEST_BYTES = 4.5 * 1000 * 1000;
export const MAX_UPLOAD_BYTES = 4 * 1000 * 1000;

/** Shown to the user in `upload.too_large`. */
export const MAX_UPLOAD_MB = MAX_UPLOAD_BYTES / (1000 * 1000);

/**
 * Most vertices a boundary may have, over all its rings. A surveyed lot or a hand-drawn site has
 * tens to hundreds; this leaves plenty of room while keeping the self-intersection check
 * (T-6, quadratic in vertices per ring) fast.
 */
export const MAX_VERTICES = 5000;

/**
 * Most bytes the shapefile parts read out of a zip may expand to. A zip declares each file's
 * size, and the reader allocates no more than that, so this bounds memory against zip bombs.
 */
export const MAX_UNZIPPED_BYTES = 16 * 1000 * 1000;
