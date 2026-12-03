import { notFound } from "next/navigation";

import { Card, Eyebrow, SampleRowsNote, StatCard, StatusPill } from "@/components/ui";
import { getTranslator } from "@/lib/i18n/catalogues";
import { pageMetadata } from "@/lib/i18n/metadata";
import { localeParam } from "@/lib/i18n/page";
import type { CriterionCategory, CriterionOutcome } from "@/types";

export const generateMetadata = pageMetadata("ui.scorecard.page_title");

// Sample rows until T-14 serves the DsiResult. Free text stays English (lang="en").
type Row = { name: string; cat: CriterionCategory; draft?: boolean; applies: boolean; ev: string; outcome: CriterionOutcome; w: number; r: string; c: string; agency: string; action: string };

const ROWS: Row[] = [
  { name: "Coastal vulnerability", cat: "pesisirai", applies: true, ev: "Published NCVI 2.84 for UPZP [ID]", outcome: "conditional", w: 20, r: "0.5", c: "10.0", agency: "JPS", action: "Site-specific coastal review" },
  { name: "Coastal setback", cat: "statutory", draft: true, applies: true, ev: "0.4 ha of site inside setback zone", outcome: "does_not_meet", w: 15, r: "0.0", c: "0.0", agency: "PBT / JPS", action: "Revise layout and footprint" },
  { name: "Land-use compatibility", cat: "policy", applies: true, ev: "Zoning layer: tourism permitted (demo)", outcome: "meets", w: 15, r: "1.0", c: "15.0", agency: "PBT / PLANMalaysia", action: "None" },
  { name: "Environmental sensitivity", cat: "guideline", applies: true, ev: "Mangrove stand 180 m from boundary", outcome: "conditional", w: 10, r: "0.5", c: "5.0", agency: "Environmental agency", action: "Ecological review" },
  { name: "Hazard exposure", cat: "guideline", applies: true, ev: "Hazard layer not loaded", outcome: "insufficient_information", w: 10, r: "—", c: "—", agency: "JPS", action: "Obtain hazard evidence" },
  { name: "Biodiversity", cat: "pesisirai", applies: true, ev: "No protected-area overlap", outcome: "meets", w: 10, r: "1.0", c: "10.0", agency: "Environmental agency", action: "None" },
  { name: "Development activities", cat: "professional", applies: true, ev: "Coastal works and outfall selected", outcome: "conditional", w: 5, r: "0.5", c: "2.5", agency: "JPS / JAS", action: "Confirm activity details" },
  { name: "Geological stability", cat: "guideline", applies: true, ev: "Geology layer not loaded", outcome: "insufficient_information", w: 10, r: "—", c: "—", agency: "JMG", action: "Obtain geology data" },
  { name: "Aquaculture zone fit", cat: "policy", applies: false, ev: "Not an aquaculture proposal", outcome: "not_applicable", w: 5, r: "—", c: "—", agency: "—", action: "—" },
];

const FILTERS: (CriterionOutcome | "all")[] = ["all", "does_not_meet", "conditional", "insufficient_information", "not_applicable"];

export default async function ScorecardPage({ params }: PageProps<"/[locale]/results/scorecard">) {
  const locale = await localeParam(params);
  if (!locale) notFound();
  const t = getTranslator(locale);
  return (
    <>
      <section className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-3">
        <StatCard size="md" label={t("ui.scorecard.dsi")} value="56.7%"><span className="text-xs text-muted">100 × 42.5 ÷ 75</span></StatCard>
        <StatCard size="md" label={t("ui.scorecard.coverage")} value="78.9%"><span className="text-xs text-muted">{t("ui.scorecard.coverage_formula", { assessed: 75, applicable: 95 })}</span></StatCard>
        <Card className="p-4">
          <Eyebrow as="div">{t("ui.scorecard.criteria")}</Eyebrow>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <StatusPill status="meets">{t("ui.scorecard.assessed", { count: 6 })}</StatusPill>
            <StatusPill status="insufficient_information">{t("ui.scorecard.insufficient", { count: 2 })}</StatusPill>
            <StatusPill status="not_applicable">{t("ui.scorecard.na", { count: 1 })}</StatusPill>
          </div>
        </Card>
        <Card className="p-4">
          <Eyebrow as="div">{t("ui.scorecard.configuration")}</Eyebrow>
          <div className="mt-1.5 text-sm font-semibold">{t("ui.scorecard.config_version")}</div>
          <StatusPill status="draft" className="mt-1">{t("ui.scorecard.weights_warning")}</StatusPill>
        </Card>
      </section>

      <SampleRowsNote locale={locale} text={t("ui.common.sample_rows")} />

      <Card as="section" className="overflow-hidden p-0">
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3.5">
          <Eyebrow className="mr-1.5">{t("ui.scorecard.show")}</Eyebrow>
          {FILTERS.map((f, i) => (
            <button key={f} type="button" aria-pressed={i === 0} className={`min-h-9 rounded-full border px-3.5 text-xs font-semibold ${i === 0 ? "border-navy bg-navy text-white" : "border-[#B9CCD8] bg-white text-body"}`}>
              {f === "all" ? t("ui.scorecard.filter_all", { count: ROWS.length }) : t(`dsi.outcome.${f}`)}
            </button>
          ))}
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
              {ROWS.map((r) => (
                <tr key={r.name} className={r.applies ? "" : "text-[#4B5862]"}>
                  <td><strong lang="en">{r.name}</strong><div className="text-[11px] font-semibold text-muted">{t(`dsi.category.${r.cat}`)}{r.draft ? ` · ${t("ui.status.draft_rule")}` : ""}</div></td>
                  <td>{t(r.applies ? "ui.scorecard.yes" : "ui.scorecard.no")}</td>
                  <td lang="en">{r.ev}</td>
                  <td><StatusPill status={r.outcome}>{t(`dsi.outcome.${r.outcome}`)}</StatusPill></td>
                  <td className="num">{r.w}</td>
                  <td className="num">{r.r}</td>
                  <td className="num">{r.c}</td>
                  <td>{r.agency}</td>
                  <td lang="en">{r.action}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-panel font-bold"><td colSpan={4}>{t("ui.scorecard.total_label")}</td><td className="num">75</td><td /><td className="num">42.5</td><td colSpan={2}>{t("ui.scorecard.total_summary", { dsi: "56.7%", coverage: "78.9%" })}</td></tr>
            </tfoot>
          </table>
        </div>
      </Card>

      <p className="m-0 text-[13px] leading-normal text-muted">{t("ui.scorecard.footnote")}</p>
    </>
  );
}
