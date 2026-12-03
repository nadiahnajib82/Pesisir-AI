import { ButtonLink, Eyebrow, PageTitle } from "@/components/ui";
import type { Translator } from "@/lib/i18n/format";
import { LOCALE_TAGS, localePath } from "@/lib/i18n/locales";

// Demo date until T-14 provides `provenance.assessedAt`.
const DEMO_ASSESSED_AT = "2026-12-02";

export function ResultsHeader({ t }: { t: Translator }) {
  const date = new Date(`${DEMO_ASSESSED_AT}T00:00:00Z`).toLocaleDateString(LOCALE_TAGS[t.locale], { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex flex-col gap-1.5">
        <Eyebrow>{t("ui.results.label")}</Eyebrow>
        <PageTitle>{t("ui.site.name")}</PageTitle>
        <span className="text-[13px] text-muted">{t("ui.site.line")} · {t("ui.site.assessed", { date })}</span>
      </div>
      <div className="flex flex-wrap gap-2.5">
        <ButtonLink href={localePath(t.locale, "/suitability")}>{t("ui.common.edit_inputs")}</ButtonLink>
        <ButtonLink variant="primary" href={localePath(t.locale, "/report")}>{t("ui.common.print")}</ButtonLink>
      </div>
    </div>
  );
}
