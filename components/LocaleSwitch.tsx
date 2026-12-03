"use client";

// EN | BM switch. Keeps the reader on the same page with the same query and hash (where the
// assessment inputs live), and remembers the choice in a cookie for the next visit.

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

import { useT } from "@/components/i18n/I18nProvider";
import { LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE, LOCALES, switchLocalePath, type Locale } from "@/lib/i18n/locales";

export function rememberLocale(locale: Locale): void {
  document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=${LOCALE_COOKIE_MAX_AGE}; samesite=lax`;
}

export function LocaleSwitch() {
  const t = useT();
  const pathname = usePathname();
  const router = useRouter();

  function choose(e: React.MouseEvent<HTMLAnchorElement>, to: Locale) {
    rememberLocale(to);
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    if (to === t.locale) return;
    const { search, hash } = window.location;
    router.push(`${switchLocalePath(pathname, to)}${search}${hash}`, { scroll: false });
  }

  return (
    <div role="group" aria-label={t("ui.lang.group")} className="flex overflow-hidden rounded-lg border border-[#5B86A6]">
      {LOCALES.map((l) => {
        const on = l === t.locale;
        const name = t(`ui.lang.${l}_name`);
        return (
          <Link
            key={l}
            href={switchLocalePath(pathname, l)}
            hrefLang={l}
            lang={l}
            aria-current={on ? "true" : undefined}
            aria-label={on ? name : t("ui.lang.switch_to", { language: name })}
            onClick={(e) => choose(e, l)}
            className={`flex min-h-9 items-center px-3.5 text-[13px] font-semibold no-underline ${on ? "bg-white text-navy" : "text-[#D6E6F2] hover:bg-[#134C72] hover:text-white"}`}
          >
            {t(`ui.lang.${l}`)}
          </Link>
        );
      })}
    </div>
  );
}
