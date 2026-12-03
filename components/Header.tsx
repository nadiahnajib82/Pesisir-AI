"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { useT } from "@/components/i18n/I18nProvider";
import { LocaleSwitch } from "@/components/LocaleSwitch";
import { Logo } from "@/components/ui";
import { localePath, stripLocale } from "@/lib/i18n/locales";

const NAV = [
  { href: "/", key: "home" },
  { href: "/vulnerability", key: "vulnerability" },
  { href: "/suitability", key: "suitability" },
  { href: "/results", key: "results" },
  { href: "/report", key: "report" },
  { href: "/data", key: "data" },
] as const;

export function Header() {
  const t = useT();
  const path = stripLocale(usePathname());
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
            href={localePath(t.locale, n.href)}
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
