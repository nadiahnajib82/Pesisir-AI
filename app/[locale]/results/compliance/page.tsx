import { notFound } from "next/navigation";

import { Card, CheckIcon, Eyebrow, SampleRowsNote, SectionTitle, StatusPill, StopIcon, type StatusKind } from "@/components/ui";
import { getTranslator } from "@/lib/i18n/catalogues";
import { pageMetadata } from "@/lib/i18n/metadata";
import { localeParam } from "@/lib/i18n/page";
import type { RuleStatus, Severity } from "@/types";

export const generateMetadata = pageMetadata("ui.compliance.page_title");

// Sample rows until T-14 serves the ComplianceResult. Free text stays English (lang="en").
type Rule = { title: string; desc: string; type: "statutory" | "guideline"; severity: Severity; status: RuleStatus; source: string; authority: string };
const RULES: Rule[] = [
  { title: "R-01 Coastal setback", desc: "Site footprint within setback distance", type: "statutory", severity: "conditional", status: "triggered", source: "[Source TBC] · [section]", authority: "PBT / JPS" },
  { title: "R-02 Prescribed activity screening", desc: "Coastal works may be a prescribed activity", type: "statutory", severity: "conditional", status: "unresolved", source: "[Source TBC] · [section]", authority: "JAS" },
  { title: "R-03 Protected mangrove area", desc: "Development inside protected mangrove", type: "statutory", severity: "prohibited", status: "not_triggered", source: "[Source TBC] · [section]", authority: "Relevant authority" },
  { title: "R-04 Coastal engineering works", desc: "Revetment or jetty proposed", type: "guideline", severity: "advisory", status: "triggered", source: "JPS coastal engineering guidance", authority: "JPS" },
  { title: "R-05 Reclamation approval", desc: "Land reclamation proposed", type: "statutory", severity: "conditional", status: "not_triggered", source: "[Source TBC] · [section]", authority: "Relevant technical agencies" },
  { title: "R-06 Drainage outfall to sea", desc: "Drainage outfall to sea proposed", type: "guideline", severity: "conditional", status: "triggered", source: "[Source TBC] · [section]", authority: "JPS / PBT" },
  { title: "R-07 Mangrove nearby", desc: "Mangrove within 500 m of the site", type: "guideline", severity: "conditional", status: "triggered", source: "[Source TBC] · [section]", authority: "Environmental agency" },
  { title: "R-08 Planning application", desc: "Development Proposal Report, where applicable", type: "statutory", severity: "conditional", status: "triggered", source: "Act 172 · [section TBC]", authority: "PBT / PLANMalaysia" },
  { title: "R-09 Erosion exposure", desc: "Erosion on an adjacent shoreline segment (class not yet assigned)", type: "guideline", severity: "conditional", status: "unresolved", source: "[Source TBC] · [section]", authority: "JPS" },
  { title: "R-10 Geological instability", desc: "Soft or unstable ground (geology layer not loaded)", type: "guideline", severity: "conditional", status: "unresolved", source: "[Source TBC] · [section]", authority: "JMG" },
];

const SEVERITY: Record<Severity, StatusKind> = { advisory: "advisory", conditional: "conditional", prohibited: "prohibited" };
const STATUS: Record<RuleStatus, StatusKind> = { triggered: "triggered", not_triggered: "not_triggered", unresolved: "unresolved" };

const MATRIX = [
  ["Setback conflict", "DSI · Coastal setback · R-01", "Review layout and development footprint", "PBT / JPS"],
  ["Erosion exposure", "DSI · Coastal vulnerability", "Obtain site-specific technical assessment", "JPS"],
  ["Sensitive ecosystem nearby", "DSI · Environmental sensitivity", "Review impacts and alternatives", "Relevant environmental agency"],
  ["Coastal engineering works", "R-04", "Prepare coastal engineering / hydraulic study", "JPS"],
  ["Missing information", "DSI · Hazard, Geology · R-02", "Obtain hazard, geology and activity evidence", "JMG / JAS / data custodian"],
];

export default async function CompliancePage({ params }: PageProps<"/[locale]/results/compliance">) {
  const locale = await localeParam(params);
  if (!locale) notFound();
  const t = getTranslator(locale);
  return (
    <>
      <div className="flex flex-wrap gap-5">
        <Card as="section" tone="success" className="flex flex-[1_1_380px] flex-col gap-2.5">
          <Eyebrow>{t("ui.compliance.status_label")}</Eyebrow>
          <span className="flex items-center gap-2.5 text-xl font-bold text-[var(--color-ok-fg)]"><CheckIcon size={26} />{t("ui.compliance.none_verified")}</span>
          <span className="text-[13px] leading-normal text-body">{t("ui.compliance.status_detail")}</span>
        </Card>
        <Card as="section" tone="danger-outline" className="flex flex-[1_1_520px] flex-col gap-3">
          <Eyebrow className="text-[var(--color-no-fg)]">{t("ui.compliance.example_label")}</Eyebrow>
          <div className="flex items-start gap-3 rounded-[10px] bg-[var(--color-no-fg)] px-4 py-3.5 text-white">
            <StopIcon size={26} className="flex-none" />
            <div className="flex flex-col gap-1"><strong className="text-base">{t("ui.compliance.example_title")}</strong><span className="text-[13px] leading-snug">{t("ui.compliance.example_detail")}</span></div>
          </div>
          <span className="text-[13px] text-body">{t("ui.compliance.example_dsi")} <strong>{t("ui.compliance.example_dsi_value")}</strong>. {t("ui.compliance.example_dsi_note")}</span>
        </Card>
      </div>

      <SampleRowsNote locale={locale} text={t("ui.common.sample_rows")} />

      <Card as="section" className="overflow-hidden p-0">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 p-4">
          <SectionTitle>{t("ui.compliance.screening")}</SectionTitle>
          <span className="flex flex-wrap gap-1.5"><StatusPill status="draft">{t("ui.status.draft_rule")}</StatusPill><StatusPill status="verified">{t("ui.status.verified_rule")}</StatusPill></span>
        </div>
        <div className="overflow-x-auto">
          <table className="data-table min-w-[900px]">
            <thead><tr><th>{t("ui.compliance.col_rule")}</th><th>{t("ui.compliance.col_type")}</th><th>{t("ui.compliance.col_severity")}</th><th>{t("ui.compliance.col_result")}</th><th>{t("ui.compliance.col_verification")}</th><th>{t("ui.compliance.col_source")}</th><th>{t("ui.compliance.col_authority")}</th></tr></thead>
            <tbody>
              {RULES.map((r) => (
                <tr key={r.title}>
                  <td lang="en"><strong>{r.title}</strong><div className="text-xs text-muted">{r.desc}</div></td>
                  <td>{t(`dsi.category.${r.type}`)}</td>
                  <td><StatusPill status={SEVERITY[r.severity]}>{t(`compliance.severity.${r.severity}`)}</StatusPill></td>
                  <td><StatusPill status={STATUS[r.status]}>{t(`compliance.status.${r.status}`)}</StatusPill></td>
                  <td><StatusPill status="draft">{t("ui.status.draft")}</StatusPill></td>
                  <td lang="en" className="text-xs text-muted">{r.source}</td>
                  <td lang="en">{r.authority}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card as="section" className="overflow-hidden p-0">
        <div className="flex flex-col gap-1 p-4">
          <SectionTitle>{t("ui.compliance.matrix")}</SectionTitle>
          <span className="text-[13px] text-muted">{t("ui.compliance.matrix_note")}</span>
        </div>
        <div className="overflow-x-auto">
          <table className="data-table min-w-[900px]">
            <thead><tr><th>{t("ui.compliance.col_issue")}</th><th>{t("ui.compliance.col_raised_by")}</th><th>{t("ui.compliance.col_action")}</th><th>{t("ui.compliance.col_referral")}</th></tr></thead>
            <tbody lang="en">
              {MATRIX.map(([issue, by, action, ref]) => (
                <tr key={issue}><td><strong>{issue}</strong></td><td>{by}</td><td>{action}</td><td>{ref}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
