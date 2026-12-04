"use client";

// DSI scorecard (T-17): every criterion of the DsiResult with its applicability, evidence,
// outcome, weight, multiplier and contribution, and the totals behind the DSI and coverage.

import { useState } from "react";

import { useResult } from "@/components/assessment/ResultProvider";
import { useT } from "@/components/i18n/I18nProvider";
import { Card, Eyebrow, Notice, StatCard, StatusPill } from "@/components/ui";
import { formatNumber, formatPct } from "@/lib/i18n/numbers";
import { dsiTotals } from "@/lib/results/view";
import type { CriterionOutcome, CriterionResult } from "@/types";

const FILTERS: (CriterionOutcome | "all")[] = ["all", "meets", "conditional", "does_not_meet", "insufficient_information", "not_applicable"];

export function ScorecardView() {
  const t = useT();
  const { result } = useResult();
  const [filter, setFilter] = useState<CriterionOutcome | "all">("all");
  const dsi = result.dsi;
  if (!dsi) return <Notice>{t("ui.results.module1_only")}</Notice>;

  const totals = dsiTotals(dsi);
  const n = (v: number, d = 1) => formatNumber(v, t.locale, d);
  const rows = filter === "all" ? dsi.criteria : dsi.criteria.filter((c) => c.outcome === filter);
  const config = result.provenance.dsiConfig;
  const dsiText = dsi.value.kind === "score" ? formatPct(dsi.value.dsiPct, t.locale) : "—";
  const coverageText = dsi.value.kind === "score" ? formatPct(dsi.value.coveragePct, t.locale) : "—";

  return (
    <>
      <section className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-3">
        <StatCard size="md" label={t(dsi.value.kind === "score" && dsi.value.preliminary ? "ui.scorecard.dsi" : "ui.scorecard.dsi_final")} value={dsiText}>
          {dsi.value.kind === "score" ? (
            <span className="text-xs text-muted">{t("ui.scorecard.dsi_formula", { contribution: n(totals.contribution), weight: n(totals.assessedWeight, 0) })}</span>
          ) : (
            <span className="text-xs text-muted">{t(dsi.value.kind === "insufficient_information" ? "ui.results.dsi_insufficient" : "ui.results.dsi_no_applicable")}</span>
          )}
        </StatCard>
        <StatCard size="md" label={t("ui.scorecard.coverage")} value={coverageText}>
          <span className="text-xs text-muted">{t("ui.scorecard.coverage_formula", { assessed: n(totals.assessedWeight, 0), applicable: n(totals.applicableWeight, 0) })}</span>
        </StatCard>
        <Card className="p-4">
          <Eyebrow as="div">{t("ui.scorecard.criteria")}</Eyebrow>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <StatusPill status="meets">{t("ui.scorecard.assessed", { count: dsi.counts.assessed })}</StatusPill>
            <StatusPill status="insufficient_information">{t("ui.scorecard.insufficient", { count: dsi.counts.unknown })}</StatusPill>
            <StatusPill status="not_applicable">{t("ui.scorecard.na", { count: dsi.counts.notApplicable })}</StatusPill>
            {dsi.counts.unknownApplicability > 0 && <StatusPill status="unknown">{t("ui.scorecard.unknown_applicability", { count: dsi.counts.unknownApplicability })}</StatusPill>}
          </div>
        </Card>
        <Card className="p-4">
          <Eyebrow as="div">{t("ui.scorecard.configuration")}</Eyebrow>
          {config ? (
            <>
              <div className="mt-1.5 text-sm font-semibold">{t("ui.scorecard.config_version", { id: config.id, version: config.version })}</div>
              {config.status === "draft" ? (
                <StatusPill status="draft" className="mt-1">{t("ui.scorecard.weights_warning")}</StatusPill>
              ) : (
                <StatusPill status="verified" className="mt-1">{t("ui.status.verified")}</StatusPill>
              )}
            </>
          ) : (
            <StatusPill status="unknown" className="mt-1.5">{t("ui.common.not_available")}</StatusPill>
          )}
        </Card>
      </section>

      {dsi.missingInformation.length > 0 && (
        <Notice>
          <strong>{t("ui.scorecard.missing_label")}</strong>
          <ul data-fact="missing" className="m-0 mt-1 list-disc pl-5">{dsi.missingInformation.map((m, i) => <li key={i}>{t.msg(m)}</li>)}</ul>
        </Notice>
      )}

      <Card as="section" className="overflow-hidden p-0">
        <div role="group" aria-label={t("ui.scorecard.show")} className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3.5">
          <Eyebrow className="mr-1.5">{t("ui.scorecard.show")}</Eyebrow>
          {FILTERS.map((f) => {
            const count = f === "all" ? dsi.criteria.length : dsi.criteria.filter((c) => c.outcome === f).length;
            const on = filter === f;
            return (
              <button
                key={f}
                type="button"
                aria-pressed={on}
                onClick={() => setFilter(f)}
                className={`min-h-9 rounded-full border px-3.5 text-xs font-semibold ${on ? "border-navy bg-navy text-white" : "border-[#B9CCD8] bg-white text-body"}`}
              >
                {f === "all" ? t("ui.scorecard.filter_all", { count }) : t("ui.scorecard.filter_outcome", { outcome: t(`dsi.outcome.${f}`), count })}
              </button>
            );
          })}
        </div>
        <div className="overflow-x-auto">
          <table className="data-table min-w-[1100px]">
            <thead>
              <tr>
                <th>{t("ui.scorecard.col_criterion")}</th><th>{t("ui.scorecard.col_applies")}</th><th>{t("ui.scorecard.col_evidence")}</th><th>{t("ui.scorecard.col_outcome")}</th>
                <th className="num">{t("ui.scorecard.col_weight")}</th><th className="num">{t("ui.scorecard.col_multiplier")}</th><th className="num">{t("ui.scorecard.col_contribution")}</th>
                <th>{t("ui.scorecard.col_agency")}</th><th>{t("ui.scorecard.col_action")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => <CriterionRow key={c.criterionId} c={c} />)}
              {rows.length === 0 && (
                <tr><td colSpan={9} className="text-muted">{t("ui.scorecard.none_in_filter")}</td></tr>
              )}
            </tbody>
            <tfoot>
              <tr className="bg-panel font-bold">
                <td colSpan={4}>{t("ui.scorecard.total_label")}</td>
                <td className="num">{n(totals.assessedWeight, 0)}</td><td />
                <td className="num">{n(totals.contribution)}</td>
                <td colSpan={2}>{t("ui.scorecard.total_summary", { dsi: dsiText, coverage: coverageText })}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </Card>

      <p className="m-0 text-[13px] leading-normal text-muted">{t("ui.scorecard.footnote")}</p>
    </>
  );
}

function CriterionRow({ c }: { c: CriterionResult }) {
  const t = useT();
  const n = (v: number, d = 1) => formatNumber(v, t.locale, d);
  const applies = c.applicability === "yes" ? "ui.scorecard.yes" : c.applicability === "no" ? "ui.scorecard.no" : "ui.scorecard.unknown";
  return (
    <tr data-fact={`criterion:${c.criterionId}`} data-value={c.outcome} className={c.outcome === "not_applicable" ? "text-[#4B5862]" : ""}>
      <td><strong>{t.msg(c.name)}</strong><div className="text-[11px] font-semibold text-muted">{t(`dsi.category.${c.category}`)}</div></td>
      <td>{c.applicability === "unknown" ? <StatusPill status="unknown">{t(applies)}</StatusPill> : t(applies)}</td>
      <td>
        {c.evidence.length === 0 ? "—" : (
          <ul className="m-0 flex list-none flex-col gap-1 p-0">{c.evidence.map((e, i) => <li key={i}>{t.msg(e)}</li>)}</ul>
        )}
      </td>
      <td><StatusPill status={c.outcome}>{t(`dsi.outcome.${c.outcome}`)}</StatusPill></td>
      <td className="num">{n(c.weight, 0)}</td>
      <td className="num">{c.multiplier === null ? "—" : n(c.multiplier, 1)}</td>
      <td className="num">{c.weightedContribution === null ? "—" : n(c.weightedContribution)}</td>
      <td>{c.reviewingAgency ?? "—"}</td>
      <td>{c.recommendedAction ? t.msg(c.recommendedAction) : "—"}</td>
    </tr>
  );
}
