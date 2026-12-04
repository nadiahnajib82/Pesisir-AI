"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";

import { useT } from "@/components/i18n/I18nProvider";
import { LocaleSwitch } from "@/components/LocaleSwitch";
import { Logo } from "@/components/ui";
import { currentQuery, subscribeCurrent } from "@/lib/client/assessment-store";
import { localePath, stripLocale } from "@/lib/i18n/locales";

/** `result`: the link opens the result being worked on (see rememberCurrent), when there is one. */
const NAV = [
  { href: "/", key: "home", result: false },
  { href: "/vulnerability", key: "vulnerability", result: true },
  { href: "/suitability", key: "suitability", result: false },
  { href: "/results", key: "results", result: true },
  { href: "/report", key: "report", result: true },
  { href: "/data", key: "data", result: false },
] as const;

export function Header() {
  const t = useT();
  const path = stripLocale(usePathname());
  // Read after hydration only (the server has no sessionStorage), so the first render matches.
  const query = useSyncExternalStore(subscribeCurrent, currentQuery, () => null);
  const active = (href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`));
  return (
    <header className="no-print flex flex-wrap items-center gap-x-7 gap-y-3 bg-navy px-4 py-3 text-white sm:px-7">
      <Link href={localePath(t.locale, "/")} className="flex items-center gap-2.5 text-white no-underline">
        <Logo />
        <span className="flex flex-col">
          <strong className="font-display text-xl leading-tight">{t("ui.brand.name")}</strong>
          <span className="text-xs text-[#A9C7DB]">{t("ui.brand.tagline")}</span>
        </span>
      </Link>
      <nav aria-label={t("ui.nav.label")} className="flex flex-1 flex-wrap gap-1">
        {NAV.map((n) => (
          <Link
            key={n.href}
            href={`${localePath(t.locale, n.href)}${n.result && query ? `?${query}` : ""}`}
            aria-current={active(n.href) ? "page" : undefined}
            className={`rounded-lg px-3 py-2.5 text-sm font-medium no-underline ${active(n.href) ? "bg-navy-2 text-white" : "text-[#D6E6F2] hover:bg-[#134C72] hover:text-white"}`}
          >
            {t(`ui.nav.${n.key}`)}
          </Link>
        ))}
      </nav>
      <LocaleSwitch />
    </header>
  );
}
