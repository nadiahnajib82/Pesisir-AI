"use client";

// The heading above every results tab (T-17): what was assessed, where, and when, from the
// AssessmentResult itself, plus edit, print, copy-link and save.

import { usePathname } from "next/navigation";

import { useResult } from "@/components/assessment/ResultProvider";
import { useT } from "@/components/i18n/I18nProvider";
import { ButtonLink, Eyebrow, PageTitle, StatusPill } from "@/components/ui";
import { encodeShareParam } from "@/lib/assessment/input";
import { refQuery } from "@/lib/client/assessment-store";
import { localePath, stripLocale } from "@/lib/i18n/locales";
import { formatDate } from "@/lib/i18n/numbers";
import { siteSummary } from "@/lib/results/view";
import { ShareActions } from "./ShareActions";

export function ResultsHeader() {
  const t = useT();
  const { result, ref, saved } = useResult();
  const path = stripLocale(usePathname());
  const input = result.context.input;
  const edit = encodeShareParam(input);
  const site = siteSummary(result, t);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <Eyebrow>{t("ui.results.label")}</Eyebrow>
          <PageTitle>{site.title}</PageTitle>
          <span className="text-[13px] text-muted">
            <span data-fact="site-line">{site.line}</span> · {t("ui.site.assessed_label")} <span data-fact="assessed">{formatDate(result.provenance.assessedAt, t.locale)}</span>
          </span>
          {result.provenance.isDemo && <StatusPill status="demo" className="self-start">{t("ui.results.demo_inputs")}</StatusPill>}
        </div>
        <div className="flex flex-wrap gap-2.5">
          <ButtonLink href={localePath(t.locale, edit.ok ? `/suitability?a=${encodeURIComponent(edit.param)}` : "/suitability")}>{t("ui.common.edit_inputs")}</ButtonLink>
          <ButtonLink variant="primary" href={localePath(t.locale, `/report?${refQuery(ref)}`)}>{t("ui.common.print")}</ButtonLink>
        </div>
      </div>
      <ShareActions path={path} resultRef={ref} saved={saved} input={input} />
    </div>
  );
}
