"use client";

// Results summary (T-17): the headline figures, the overall screening outcome, the key issues and
// the plain-language explanation, all from the AssessmentResult in the URL.

import Link from "next/link";

import { useResult } from "@/components/assessment/ResultProvider";
import { useT } from "@/components/i18n/I18nProvider";
import { ButtonLink, Card, CheckIcon, Eyebrow, Meter, Notice, SectionTitle, StatCard, StatusPill, StopIcon } from "@/components/ui";
import { buildFallback } from "@/lib/ai/fallback";
import { refQuery } from "@/lib/client/assessment-store";
import { localePath } from "@/lib/i18n/locales";
import { formatPct } from "@/lib/i18n/numbers";
import { hasModule2, issueStatus, unresolvedRules } from "@/lib/results/view";
import type { AssessmentResult } from "@/types";
import { ExplanationToggle } from "./ExplanationToggle";
import { VulnerabilityStat } from "./VulnerabilityStat";

export function SummaryView({ aiEnabled }: { aiEnabled: boolean }) {
  const t = useT();
  const { result, ref } = useResult();
  const query = `?${refQuery(ref)}`;
  const explanation = <ExplanationToggle fallback={buildFallback(result)} request={aiEnabled ? ref : null} />;

  if (!hasModule2(result)) {
    return (
      <>
        <section aria-label={t("ui.results.key_results")} className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-4">
          <VulnerabilityStat result={result} />
        </section>
        <Notice>{t("ui.results.module1_only")}</Notice>
        <div className="flex flex-wrap gap-5">{explanation}</div>
        <Limitations result={result} />
      </>
    );
  }

  const dsi = result.dsi!;
  const compliance = result.compliance!;
  const unresolved = unresolvedRules(result);
  const hasDraftProhibitions = compliance.findings.some((f) => f.severity === "prohibited" && f.verification === "draft");

  return (
    <>
      <section aria-label={t("ui.results.key_results")} className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-4">
        <VulnerabilityStat result={result} />

        {dsi.value.kind === "score" ? (
          <StatCard label={t("ui.results.dsi")} value={<span data-fact="dsi-value">{formatPct(dsi.value.dsiPct, t.locale)}</span>}>
            {dsi.value.preliminary && <StatusPill status="unknown" className="self-start">{t("ui.results.preliminary_partial")}</StatusPill>}
            <span className="text-xs text-muted">{dsi.classLabel ? t.msg(dsi.classLabel) : t("ui.results.no_class_mapping")}</span>
          </StatCard>
        ) : (
          <StatCard label={t("ui.results.dsi")} value={<span data-fact="dsi-value">—</span>}>
            <StatusPill status={dsi.value.kind === "insufficient_information" ? "insufficient_information" : "not_applicable"} className="self-start">
              {t(dsi.value.kind === "insufficient_information" ? "ui.results.dsi_insufficient" : "ui.results.dsi_no_applicable")}
            </StatusPill>
          </StatCard>
        )}

        <StatCard label={t("ui.results.coverage")} value={<span data-fact="dsi-coverage">{dsi.value.kind === "score" ? formatPct(dsi.value.coveragePct, t.locale) : "—"}</span>}>
          {dsi.value.kind === "score" && <Meter pct={dsi.value.coveragePct} label={t("ui.results.coverage")} />}
          <span className="text-xs text-muted" data-fact="coverage-counts">{t("ui.results.coverage_counts", { assessed: dsi.counts.assessed, insufficient: dsi.counts.unknown, na: dsi.counts.notApplicable })}</span>
          {dsi.counts.unknownApplicability > 0 && <span className="text-xs text-muted">{t("ui.results.unknown_applicability", { count: dsi.counts.unknownApplicability })}</span>}
        </StatCard>

        <Card className="flex flex-col gap-2">
          <Eyebrow>{t("ui.results.prohibition")}</Eyebrow>
          {compliance.verifiedProhibition ? (
            <span className="flex items-center gap-2 text-lg font-bold text-[var(--color-no-fg)]"><StopIcon size={22} /><span data-fact="prohibition">{t.msg(compliance.verifiedProhibition.title)}</span></span>
          ) : (
            <span className="flex items-center gap-2 text-lg font-bold text-[var(--color-ok-fg)]"><CheckIcon size={22} /><span data-fact="prohibition">{t("ui.results.none_verified")}</span></span>
          )}
          {compliance.potentialRestrictions.length > 0 && (
            <StatusPill status="unknown" className="self-start">{t("ui.results.potential_restrictions", { count: compliance.potentialRestrictions.length })}</StatusPill>
          )}
          {unresolved.length > 0 && <StatusPill status="unresolved" className="self-start">{t("ui.results.rules_unresolved", { count: unresolved.length })}</StatusPill>}
          {hasDraftProhibitions && <span className="text-xs text-muted">{t("ui.results.draft_cannot_prohibit")}</span>}
        </Card>
      </section>

      <div className="flex flex-wrap gap-5">
        <Card as="section" className="flex min-w-0 flex-[999_1_560px] flex-col gap-1">
          <div className="mb-2 flex flex-col gap-1.5 rounded-[10px] border border-line bg-panel px-4 py-3.5">
            <Eyebrow>{t("ui.results.overall")}</Eyebrow>
            <strong className="text-[17px] text-navy" data-fact="outcome">{result.outcome?.value ? t(`screening.outcome.${result.outcome.value}`) : t("ui.results.no_class")}</strong>
            {result.outcome && <span className="text-[13px] leading-normal text-body" data-fact="outcome-reason">{t.msg(result.outcome.reason)}</span>}
          </div>
          <SectionTitle className="mb-1 mt-2">{t("ui.results.key_issues")}</SectionTitle>
          {result.matrix.length === 0 ? (
            <p className="m-0 py-3 text-sm text-muted">{t("ui.results.no_issues")}</p>
          ) : (
            result.matrix.map((row, n) => {
              const status = issueStatus(row, result);
              return (
                <div key={row.issue} data-fact={`issue:${row.issue}`} data-value={row.referral} className={`flex flex-wrap items-start gap-3 py-3 text-sm leading-snug ${n < result.matrix.length - 1 ? "border-b border-hair" : ""}`}>
                  <StatusPill status={status}>{t(`ui.results.issue_status.${status}`)}</StatusPill>
                  <span className="flex min-w-[200px] flex-1 flex-col gap-0.5">
                    <strong>{t(`matrix.issue.${row.issue}`)}</strong>
                    <span className="text-body">{t.msg(row.action)}</span>
                  </span>
                  <Link href={`${localePath(t.locale, "/results/compliance")}${query}`} className="text-[13px] font-semibold">{row.referral}</Link>
                </div>
              );
            })
          )}
        </Card>
        {explanation}
      </div>

      <Limitations result={result} />

      <div className="flex flex-wrap gap-2.5">
        <ButtonLink href={`${localePath(t.locale, "/results/scorecard")}${query}`}>{t("ui.results.see_scorecard")}</ButtonLink>
        <ButtonLink href={`${localePath(t.locale, "/results/checklist")}${query}`}>{t("ui.results.see_checklist")}</ButtonLink>
      </div>
    </>
  );
}

/** What the result cannot tell: vulnerability limitations and the coverage reason, as on the report. */
function Limitations({ result }: { result: AssessmentResult }) {
  const t = useT();
  const items = [...result.vulnerability.limitations, ...(result.context.coverageReason ? [result.context.coverageReason] : [])];
  if (items.length === 0) return null;
  return (
    <Card as="section" className="flex flex-col gap-1.5">
      <SectionTitle>{t("ui.results.limitations")}</SectionTitle>
      <ul data-fact="limitations" className="m-0 list-disc pl-5 text-[13px] leading-normal">{items.map((m, i) => <li key={i}>{t.msg(m)}</li>)}</ul>
    </Card>
  );
}
