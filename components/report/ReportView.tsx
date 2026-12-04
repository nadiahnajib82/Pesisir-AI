"use client";

// The A4 report (T-17, ARCHITECTURE.md §12): the same AssessmentResult as the screens, in the
// reader's language. Printed with the browser (Save as PDF).
//
// The sheet is one table: its header (title, reference and, for demo or draft data, the demo
// banner) and its footer (the screening-only statement) repeat on every printed page, whatever
// the page breaks. Each section is a row, so pages break between sections where possible.
// Elements carrying a `data-fact` attribute are the same facts the results screens mark, so a test
// can check that both show the same inputs, results, coverage and limitations.

import { useResult } from "@/components/assessment/ResultProvider";
import { useT } from "@/components/i18n/I18nProvider";
import { ButtonLink, DemoBanner } from "@/components/ui";
import { buildFallback, renderFallback } from "@/lib/ai/fallback";
import { refQuery } from "@/lib/client/assessment-store";
import { localePath } from "@/lib/i18n/locales";
import { formatDate, formatHectares, formatLatLon, formatNumber, formatPct } from "@/lib/i18n/numbers";
import { dsiTotals, hasModule2, siteSummary, unresolvedRules } from "@/lib/results/view";
import type { AssessmentResult, Msg } from "@/types";
import { PrintButton } from "./PrintButton";
import { ReportMap } from "./ReportMap";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <tr className="avoid-break">
      <td className="pb-3.5 align-top">
        <section className="flex flex-col gap-1.5">
          <h2 className="m-0 border-b-[1.5px] border-teal pb-0.5 font-display text-[12.5px] font-bold text-navy">{title}</h2>
          {children}
        </section>
      </td>
    </tr>
  );
}

const th = "bg-[#EEF4F8] px-1.5 py-1 text-left font-semibold text-body";
const td = "border-b border-[#E4EBF0] px-1.5 py-1 align-top";
const num = "text-right";

function Field({ label, children, fact }: { label: string; children: React.ReactNode; fact?: string }) {
  return (
    <div>
      <span className="text-muted">{label}:</span> <span data-fact={fact}>{children}</span>
    </div>
  );
}

function MsgList({ items, fact }: { items: Msg[]; fact?: string }) {
  const t = useT();
  if (items.length === 0) return null;
  return <ul data-fact={fact} className="m-0 list-disc pl-4">{items.map((m, i) => <li key={i}>{t.msg(m)}</li>)}</ul>;
}

export function ReportView() {
  const t = useT();
  const { result, ref } = useResult();
  const back = `${localePath(t.locale, hasModule2(result) ? "/results" : "/vulnerability")}?${refQuery(ref)}`;
  return (
    <div className="flex flex-1 flex-col bg-[#E4EAEE] print:bg-white">
      <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-line bg-white px-4 py-3.5 sm:px-7">
        <div className="flex flex-col gap-0.5">
          <strong className="text-base text-navy">{t("ui.report.preview", { site: siteSummary(result, t).title })}</strong>
          <span className="text-[13px] text-muted">{t("ui.report.preview_note")}</span>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <ButtonLink href={back}>{t("ui.common.back_to_results")}</ButtonLink>
          <PrintButton />
        </div>
      </div>
      <main className="flex flex-1 justify-center px-4 pb-12 pt-8 print:block print:p-0">
        <ReportSheet result={result} />
      </main>
    </div>
  );
}

/** The printable sheet. Exported for the report/results agreement test. */
export function ReportSheet({ result }: { result: AssessmentResult }) {
  const t = useT();
  const { context, vulnerability: v, dsi, compliance, provenance } = result;
  const input = context.input;
  const site = siteSummary(result, t);
  const assessed = formatDate(provenance.assessedAt, t.locale);
  const totals = dsi ? dsiTotals(dsi) : null;
  const unresolved = unresolvedRules(result);
  const limitations = [...v.limitations, ...(context.coverageReason ? [context.coverageReason] : [])];

  return (
    <article lang={t.locale} aria-label={t("ui.report.title")} className="print-sheet w-full max-w-[720px] bg-white p-10 text-[11px] leading-[1.45] shadow-[0_6px_24px_rgba(11,59,92,.18)]">
      <table className="report-frame w-full border-collapse">
        <thead>
          <tr>
            <td className="pb-3">
              <div className="flex items-start justify-between gap-4">
                <div className="flex flex-col gap-0.5">
                  <strong className="font-display text-lg text-navy">{t("ui.report.title")}</strong>
                  <span className="text-muted">{t("ui.report.subtitle", { date: assessed, ref: result.id.slice(0, 12) })}</span>
                </div>
                <strong className="font-display text-[13px] text-teal">PesisirAI</strong>
              </div>
              {provenance.isDemo && <div className="mt-2"><DemoBanner compact badge={t("ui.demo.badge")} text={t("ui.demo.banner")} /></div>}
            </td>
          </tr>
        </thead>
        <tfoot>
          <tr><td className="pt-2 text-[9px] text-muted">{t("ui.report.footer")}</td></tr>
        </tfoot>
        <tbody>
          <Section title={t("ui.report.s_site")}>
            <div className="font-semibold">{site.title}</div>
            <div className="text-muted" data-fact="site-line">{site.line}</div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-0.5">
              <Field label={t("ui.report.location")}>{`${context.district?.name ?? input.district}, ${context.state?.name ?? input.state}`}</Field>
              <Field label={t("ui.report.coordinates")}>{input.point ? formatLatLon(input.point) : t("ui.common.not_available")}</Field>
              <Field label={t("ui.report.area")}>{context.areaM2 !== undefined ? t("ui.report.area_value", { ha: formatHectares(context.areaM2, t.locale), m2: formatNumber(Math.round(context.areaM2), t.locale, 0) }) : t("ui.common.not_available")}</Field>
              <Field label={t("ui.report.development")}>{input.developmentType ? t(`development_type.${input.developmentType}`) : t("ui.report.not_given")}</Field>
              <Field label={t("ui.report.activities")}>{input.activities === undefined ? t("ui.report.not_given") : input.activities.length === 0 ? t("ui.report.none") : input.activities.map((a) => t(`activity.${a}`)).join("; ")}</Field>
              <Field label={t("ui.report.spatial_unit")}>{context.upzp ? t("ui.site.upzp", { code: context.upzp.code }) : t(`ui.report.scale.${context.spatialUnit.scale}`)}</Field>
              <Field label={t("ui.report.supported_area")}>{t(`ui.report.tri.${context.inSupportedArea}`)}</Field>
              <Field label={t("ui.report.assessed")} fact="assessed">{assessed}</Field>
            </div>
          </Section>

          <Section title={t("ui.report.s_map")}>
            <ReportMap input={input} />
          </Section>

          <Section title={t("ui.report.s_vulnerability")}>
            <div className="grid grid-cols-2 gap-x-4 gap-y-0.5">
              <Field label={t("ui.report.index")} fact="vuln-index">{v.index === null ? "—" : formatNumber(v.index, t.locale, 2)}</Field>
              <Field label={t("ui.report.class")} fact="vuln-class">{v.index === null ? t("ui.results.index_unknown") : v.classLabel ? t.msg(v.classLabel) : t("ui.results.unclassified")}</Field>
              <Field label={t("ui.report.source")}>{t(v.source === "published" ? "ui.results.ncvi_scale" : "ui.results.cvi_calculated")}</Field>
              {v.publicationRef && <Field label={t("ui.report.publication")}>{v.publicationRef}</Field>}
            </div>
            {v.components.length > 0 && (
              <div>
                <span className="text-muted">{t("ui.vulnerability.components")}:</span>{" "}
                {v.components.map((c) => `${t(`cvi.component.${c.component}`)} ${c.value === null ? t("ui.common.not_available") : formatNumber(c.value, t.locale, 2)}`).join(" · ")}
              </div>
            )}
            {v.contributingFactors.length > 0 && (<><span className="text-muted">{t("ui.vulnerability.factors")}:</span><MsgList items={v.contributingFactors} /></>)}
          </Section>

          {dsi && totals && (
            <Section title={t("ui.report.s_dsi")}>
              <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1">
                <strong className="font-display text-xl text-navy" data-fact="dsi-value">{dsi.value.kind === "score" ? formatPct(dsi.value.dsiPct, t.locale) : "—"}</strong>
                <span>
                  {dsi.value.kind === "score"
                    ? [dsi.value.preliminary ? t("ui.results.preliminary_partial") : null, dsi.classLabel ? t.msg(dsi.classLabel) : t("ui.results.no_class_mapping")].filter(Boolean).join(" · ")
                    : t(dsi.value.kind === "insufficient_information" ? "ui.results.dsi_insufficient" : "ui.results.dsi_no_applicable")}
                </span>
              </div>
              <table className="w-full border-collapse text-[10px]">
                <thead>
                  <tr>
                    <th className={th}>{t("ui.scorecard.col_criterion")}</th><th className={th}>{t("ui.scorecard.col_outcome")}</th>
                    <th className={`${th} ${num}`}>{t("ui.report.col_w")}</th><th className={`${th} ${num}`}>{t("ui.report.col_r")}</th><th className={`${th} ${num}`}>{t("ui.report.col_wr")}</th>
                  </tr>
                </thead>
                <tbody>
                  {dsi.criteria.map((c) => (
                    <tr key={c.criterionId} data-fact={`criterion:${c.criterionId}`} data-value={c.outcome}>
                      <td className={td}>{t.msg(c.name)}</td>
                      <td className={td}>{t(`dsi.outcome.${c.outcome}`)}</td>
                      <td className={`${td} ${num}`}>{formatNumber(c.weight, t.locale, 0)}</td>
                      <td className={`${td} ${num}`}>{c.multiplier === null ? "—" : formatNumber(c.multiplier, t.locale, 1)}</td>
                      <td className={`${td} ${num}`}>{c.weightedContribution === null ? "—" : formatNumber(c.weightedContribution, t.locale, 1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <span className="text-muted">{t("ui.report.dsi_note", { config: provenance.dsiConfig ? `${provenance.dsiConfig.id} v${provenance.dsiConfig.version}` : "—", status: provenance.dsiConfig ? t(`ui.status.${provenance.dsiConfig.status}`) : "—" })}</span>
            </Section>
          )}

          <Section title={t("ui.report.s_coverage")}>
            {dsi ? (
              <>
                <div>
                  <span data-fact="dsi-coverage">{dsi.value.kind === "score" ? formatPct(dsi.value.coveragePct, t.locale) : "—"}</span>
                  {totals && dsi.value.kind === "score" ? ` · ${t("ui.scorecard.coverage_formula", { assessed: formatNumber(totals.assessedWeight, t.locale, 0), applicable: formatNumber(totals.applicableWeight, t.locale, 0) })}` : ""}
                </div>
                <div data-fact="coverage-counts">{t("ui.results.coverage_counts", { assessed: dsi.counts.assessed, insufficient: dsi.counts.unknown, na: dsi.counts.notApplicable })}</div>
                {dsi.counts.unknownApplicability > 0 && <div>{t("ui.results.unknown_applicability", { count: dsi.counts.unknownApplicability })}</div>}
                {dsi.missingInformation.length > 0 && (<><span className="text-muted">{t("ui.scorecard.missing_label")}</span><MsgList items={dsi.missingInformation} fact="missing" /></>)}
              </>
            ) : (
              <div>{t("ui.results.module1_only")}</div>
            )}
            {limitations.length > 0 && (<><span className="text-muted">{t("ui.report.limitations")}</span><MsgList items={limitations} fact="limitations" /></>)}
          </Section>

          {compliance && (
            <Section title={t("ui.report.s_outcome")}>
              <div><strong data-fact="outcome">{result.outcome?.value ? t(`screening.outcome.${result.outcome.value}`) : t("ui.results.no_class")}</strong></div>
              {result.outcome && <div data-fact="outcome-reason">{t.msg(result.outcome.reason)}</div>}
            </Section>
          )}

          {compliance && (
            <Section title={t("ui.report.s_compliance")}>
              <div>
                <strong data-fact="prohibition">{compliance.verifiedProhibition ? t.msg(compliance.verifiedProhibition.title) : t("ui.results.none_verified")}</strong>
                {compliance.potentialRestrictions.length > 0 && ` · ${t("ui.results.potential_restrictions", { count: compliance.potentialRestrictions.length })}`}
                {unresolved.length > 0 && ` · ${t("ui.results.rules_unresolved", { count: unresolved.length })}`}
              </div>
              <table className="w-full border-collapse text-[10px]">
                <thead>
                  <tr>
                    <th className={th}>{t("ui.compliance.col_rule")}</th><th className={th}>{t("ui.compliance.col_severity")}</th>
                    <th className={th}>{t("ui.compliance.col_result")}</th><th className={th}>{t("ui.compliance.col_verification")}</th><th className={th}>{t("ui.compliance.col_source")}</th>
                  </tr>
                </thead>
                <tbody>
                  {compliance.findings.map((f) => (
                    <tr key={f.ruleId} data-fact={`rule:${f.ruleId}`} data-value={f.status}>
                      <td className={td}>{f.ruleId} · {t.msg(f.title)}</td>
                      <td className={td}>{t(`compliance.severity.${f.severity}`)}</td>
                      <td className={td}>{t(`compliance.status.${f.status}`)}{f.restriction ? ` · ${t(`compliance.restriction.${f.restriction}`)}` : ""}</td>
                      <td className={td}>{t(f.verification === "verified" ? "ui.status.verified_rule" : "ui.status.draft_rule")}</td>
                      <td className={td}>{f.source.section ? `${f.source.document} · ${f.source.section}` : f.source.document}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Section>
          )}

          {compliance && (
            <Section title={t("ui.report.s_actions")}>
              {result.matrix.length === 0 ? <div>{t("ui.results.no_issues")}</div> : (
                <table className="w-full border-collapse text-[10px]">
                  <thead><tr><th className={th}>{t("ui.compliance.col_issue")}</th><th className={th}>{t("ui.compliance.col_action")}</th><th className={th}>{t("ui.compliance.col_referral")}</th></tr></thead>
                  <tbody>
                    {result.matrix.map((row) => (
                      <tr key={row.issue} data-fact={`issue:${row.issue}`} data-value={row.referral}>
                        <td className={td}>{t(`matrix.issue.${row.issue}`)}</td><td className={td}>{t.msg(row.action)}</td><td className={td}>{row.referral}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Section>
          )}

          {compliance && (
            <Section title={t("ui.report.s_checklist")}>
              {result.checklist.length === 0 ? <div>{t("ui.checklist.none")}</div> : (
                <table className="w-full border-collapse text-[10px]">
                  <thead><tr><th className={th}>{t("ui.report.col_item")}</th><th className={th}>{t("ui.report.col_group")}</th><th className={th}>{t("ui.report.col_agency")}</th><th className={th}>{t("ui.compliance.col_source")}</th></tr></thead>
                  <tbody>
                    {result.checklist.map((i) => (
                      <tr key={i.id} data-fact={`item:${i.id}`} data-value={i.group}>
                        <td className={td}>{t.msg(i.title)}</td><td className={td}>{t(`checklist.group.${i.group}`)}</td><td className={td}>{i.agency}</td>
                        <td className={td}>{i.source.section ? `${i.source.document} · ${i.source.section}` : i.source.document}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              <span className="text-muted">{t("ui.report.checklist_note")}</span>
            </Section>
          )}

          <Section title={t("ui.report.s_explanation")}>
            {renderFallback(buildFallback(result), t.msg).map((p, i) => <p key={i} className="m-0">{p}</p>)}
          </Section>

          <Section title={t("ui.report.s_sources")}>
            <ul className="m-0 list-disc pl-4">
              {([["ui.data.methodology", provenance.methodology], ["ui.data.dsi", provenance.dsiConfig], ["ui.data.rules", provenance.rules], ["ui.report.matrix", provenance.matrix]] as const).map(([k, ref]) =>
                ref ? <li key={k}>{t(k)}: {ref.id} v{ref.version} · {t(`ui.status.${ref.status}`)}</li> : null,
              )}
              {provenance.datasets.map((d) => (
                <li key={`${d.id}@${d.version}`}>{t("ui.report.dataset", { id: d.id, version: d.version, status: t(`ui.status.${d.status}`) })}{d.isDemo ? ` · ${t("ui.status.demo")}` : ""}</li>
              ))}
            </ul>
            <div className="text-muted">{t("ui.report.result_id", { id: result.id })}</div>
          </Section>

          <Section title={t("ui.report.s_statement")}>
            <div>{t("ui.report.statement")}</div>
          </Section>
        </tbody>
      </table>
    </article>
  );
}
