// Language routing (T-17). Every page lives under /en/… or /ms/…. A path without a locale
// is redirected to the reader's remembered language (cookie), else NEXT_PUBLIC_DEFAULT_LOCALE,
// else English. API routes and static files are not touched.

import { NextResponse, type NextRequest } from "next/server";

import { defaultLocale, isLocale, LOCALE_COOKIE, localeOfPath, switchLocalePath } from "@/lib/i18n/locales";

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (localeOfPath(pathname) !== null) return;

  const remembered = request.cookies.get(LOCALE_COOKIE)?.value;
  const locale = isLocale(remembered) ? remembered : defaultLocale(process.env.NEXT_PUBLIC_DEFAULT_LOCALE);
  const url = request.nextUrl.clone();
  url.pathname = switchLocalePath(pathname, locale);
  return NextResponse.redirect(url);
}

export const config = {
  // Skip API routes, Next.js internals and any path with a file extension (favicon, images).
  matcher: ["/((?!api|_next|.*\\..*).*)"],
};
