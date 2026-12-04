"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

import { useT } from "@/components/i18n/I18nProvider";
import { localePath, stripLocale } from "@/lib/i18n/locales";

const TABS = [
  { href: "/results", key: "tab_summary" },
  { href: "/results/scorecard", key: "tab_scorecard" },
  { href: "/results/compliance", key: "tab_compliance" },
  { href: "/results/checklist", key: "tab_checklist" },
] as const;

/** Result tabs. Each keeps the query (`?a=` or `?saved=`), so every tab shows the same assessment. */
export function ResultTabs() {
  const t = useT();
  const path = stripLocale(usePathname());
  const search = useSearchParams().toString();
  return (
    <nav aria-label={t("ui.results.tabs")} className="flex flex-wrap gap-1 border-b border-line">
      {TABS.map((tab) => {
        const on = path === tab.href;
        return (
          <Link
            key={tab.href}
            href={`${localePath(t.locale, tab.href)}${search ? `?${search}` : ""}`}
            aria-current={on ? "page" : undefined}
            className={`-mb-px border-b-[3px] px-4 py-3 text-sm font-semibold no-underline ${on ? "border-teal text-navy" : "border-transparent text-muted hover:text-navy"}`}
          >
            {t(`ui.results.${tab.key}`)}
          </Link>
        );
      })}
    </nav>
  );
}
