// Security headers for every response (T-20), applied in next.config.ts.
//
// The Content-Security-Policy is static (set at build time), not nonce-based: nonces need every
// page rendered per request, which turns off Cache Components and Partial Prerendering
// (Next.js 16 CSP guide). So `script-src` allows inline scripts, which Next.js uses to hydrate
// static pages; everything else is locked to this site.
//
// MapLibre needs: `worker-src blob:` (its web worker), `img-src data: blob:` (sprites and canvas
// images) and `connect-src 'self'` (the map loads only our own /api/layers and /api/overview;
// there are no outside tile or glyph hosts). Add a host here if a basemap is ever added.

export interface HeaderOptions {
  /** `next dev` needs 'unsafe-eval' for React's error overlays. */
  isDev: boolean;
  /** Vercel preview deployments load the Vercel toolbar from vercel.live. */
  isPreview: boolean;
}

const VERCEL_TOOLBAR = 'https://vercel.live';

export function contentSecurityPolicy({ isDev, isPreview }: HeaderOptions): string {
  const toolbar = isPreview ? ` ${VERCEL_TOOLBAR}` : '';
  const directives = [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}${toolbar}`,
    `style-src 'self' 'unsafe-inline'${toolbar}`,
    `img-src 'self' data: blob:${toolbar}`,
    `font-src 'self'${toolbar}`,
    `connect-src 'self'${toolbar}`,
    "worker-src 'self' blob:",
    "child-src 'self' blob:",
    `frame-src ${isPreview ? VERCEL_TOOLBAR : "'none'"}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(isDev ? [] : ['upgrade-insecure-requests']),
  ];
  return directives.join('; ');
}

/** Next.js header entry. (Built by a helper: `{ key: '…' }` literals read as message keys to tests.) */
const header = (key: string, value: string) => ({ key, value });

export function securityHeaders(opts: HeaderOptions): { key: string; value: string }[] {
  return [
    header('Content-Security-Policy', contentSecurityPolicy(opts)),
    header('X-Content-Type-Options', 'nosniff'),
    header('Referrer-Policy', 'strict-origin-when-cross-origin'),
    header('X-Frame-Options', 'DENY'),
    // The site uses none of these; geolocation stays allowed for this origin only, in case
    // "use my location" is added to the map.
    header('Permissions-Policy', 'camera=(), microphone=(), payment=(), usb=(), geolocation=(self)'),
    header('Cross-Origin-Opener-Policy', 'same-origin'),
  ];
}
