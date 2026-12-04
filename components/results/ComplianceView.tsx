"use client";

// Compliance & actions (T-17): the prohibition status, every rule finding with its source and
// evidence, and the issue → action → agency matrix, from the ComplianceResult and MatrixRows.

import { useResult } from "@/components/assessment/ResultProvider";
import { useT } from "@/components/i18n/I18nProvider";
import { Card, CheckIcon, Eyebrow, Notice, SectionTitle, StatusPill, StopIcon, type StatusKind } from "@/components/ui";
import { formatPct } from "@/lib/i18n/numbers";
import { nameIndex, unresolvedRules } from "@/lib/results/view";
import type { RuleFinding } from "@/types";

const RESTRICTION: Record<NonNullable<RuleFinding["restriction"]>, StatusKind> = {
  verified_prohibition: "prohibited",
  potential_restriction_unverified: "unknown",
  potential_restriction_unresolved: "unresolved",
};

export function ComplianceView() {
  const t = useT();
  const { result } = useResult();
  const compliance = result.compliance;
  if (!compliance) return <Notice>{t("ui.results.module1_only")}</Notice>;

  const names = nameIndex(result);
  const unresolved = unresolvedRules(result);
  const draftProhibitions = compliance.findings.filter((f) => f.severity === "prohibited" && f.verification === "draft");
  const verified = compliance.verifiedProhibition;
  const dsi = result.dsi?.value;

  return (
    <>
      <div className="flex flex-wrap gap-5">
        {verified ? (
          <Card as="section" tone="danger-outline" className="flex flex-[1_1_520px] flex-col gap-3">
            <Eyebrow className="text-[var(--color-no-fg)]">{t("ui.compliance.status_label")}</Eyebrow>
            <div className="flex items-start gap-3 rounded-[10px] bg-[var(--color-no-fg)] px-4 py-3.5 text-white">
              <StopIcon size={26} className="flex-none" />
              <div className="flex flex-col gap-1">
                <strong className="text-base">{t("screening.outcome.prohibited_under_applicable_criteria")}</strong>
                <span className="text-[13px] leading-snug">
                  {t.msg(verified.title)} · {sourceText(verified)} · {t("ui.compliance.authority", { authority: verified.authority.join(" / ") })}
                </span>
              </div>
            </div>
            {dsi?.kind === "score" && (
              <span className="text-[13px] text-body">{t("ui.compliance.dsi_beside", { dsi: formatPct(dsi.dsiPct, t.locale) })}</span>
            )}
          </Card>
        ) : (
          <Card as="section" tone="success" className="flex flex-[1_1_380px] flex-col gap-2.5">
            <Eyebrow>{t("ui.compliance.status_label")}</Eyebrow>
            <span className="flex items-center gap-2.5 text-xl font-bold text-[var(--color-ok-fg)]"><CheckIcon size={26} />{t("ui.compliance.none_verified")}</span>
            <span className="text-[13px] leading-normal text-body">
              {t("ui.compliance.status_counts", { draft: draftProhibitions.length, unresolved: unresolved.length })}
            </span>
          </Card>
        )}

        {compliance.potentialRestrictions.length > 0 && (
          <Card as="section" className="flex flex-[1_1_420px] flex-col gap-2">
            <SectionTitle>{t("ui.compliance.potential_title")}</SectionTitle>
            <span className="text-[13px] text-muted">{t("ui.compliance.potential_note")}</span>
            {compliance.potentialRestrictions.map((f) => (
              <div key={f.ruleId} className="flex flex-wrap items-center gap-2 border-t border-hair pt-2 text-sm">
                <StatusPill status={RESTRICTION[f.restriction ?? "potential_restriction_unverified"]}>{t(`compliance.restriction.${f.restriction ?? "potential_restriction_unverified"}`)}</StatusPill>
                <strong>{t.msg(f.title)}</strong>
              </div>
            ))}
          </Card>
        )}
      </div>

      {compliance.unresolvedMandatory.length > 0 && (
        <Notice tone="warning">{t("ui.compliance.unresolved_mandatory", { count: compliance.unresolvedMandatory.length })}</Notice>
      )}

      <Card as="section" className="overflow-hidden p-0">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 p-4">
          <SectionTitle>{t("ui.compliance.screening")}</SectionTitle>
          <span className="text-[13px] text-muted">{t("ui.compliance.rule_count", { count: compliance.findings.length })}</span>
        </div>
        <div className="overflow-x-auto">
          <table className="data-table min-w-[960px]">
            <thead>
              <tr>
                <th>{t("ui.compliance.col_rule")}</th><th>{t("ui.compliance.col_severity")}</th><th>{t("ui.compliance.col_result")}</th>
                <th>{t("ui.compliance.col_verification")}</th><th>{t("ui.compliance.col_source")}</th><th>{t("ui.compliance.col_authority")}</th>
              </tr>
            </thead>
            <tbody>
              {compliance.findings.map((f) => (
                <tr key={f.ruleId} data-fact={`rule:${f.ruleId}`} data-value={f.status}>
                  <td>
                    <strong>{f.ruleId} · {t.msg(f.title)}</strong>
                    <div className="text-xs text-muted">{t.msg(f.description)}</div>
                    {f.evidence.length > 0 && (
                      <details className="mt-1 text-xs">
                        <summary className="cursor-pointer font-semibold text-ocean">{t("ui.compliance.why")}</summary>
                        <ul className="m-0 mt-1 list-disc pl-4 text-body">{f.evidence.map((e, i) => <li key={i}>{t.msg(e)}</li>)}</ul>
                      </details>
                    )}
                  </td>
                  <td><StatusPill status={f.severity}>{t(`compliance.severity.${f.severity}`)}</StatusPill></td>
                  <td>
                    <StatusPill status={f.status}>{t(`compliance.status.${f.status}`)}</StatusPill>
                    {f.restriction && <div className="mt-1"><StatusPill status={RESTRICTION[f.restriction]}>{t(`compliance.restriction.${f.restriction}`)}</StatusPill></div>}
                  </td>
                  <td>
                    <StatusPill status={f.verification === "verified" ? "verified" : "draft"}>{t(f.verification === "verified" ? "ui.status.verified_rule" : "ui.status.draft_rule")}</StatusPill>
                  </td>
                  <td className="text-xs text-muted">
                    {f.source.url ? <a href={f.source.url} rel="noopener noreferrer" target="_blank">{sourceText(f)}</a> : sourceText(f)}
                  </td>
                  <td>{f.authority.join(" / ")}</td>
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
        {result.matrix.length === 0 ? (
          <p className="m-0 px-4 pb-4 text-sm text-muted">{t("ui.results.no_issues")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table min-w-[900px]">
              <thead><tr><th>{t("ui.compliance.col_issue")}</th><th>{t("ui.compliance.col_raised_by")}</th><th>{t("ui.compliance.col_action")}</th><th>{t("ui.compliance.col_referral")}</th></tr></thead>
              <tbody>
                {result.matrix.map((row) => (
                  <tr key={row.issue}>
                    <td><strong>{t(`matrix.issue.${row.issue}`)}</strong></td>
                    <td>
                      {[
                        ...row.raisedBy.criterionIds.map((id) => t("ui.compliance.raised_dsi", { name: names.criteria.has(id) ? t.msg(names.criteria.get(id)!) : id })),
                        ...row.raisedBy.ruleIds.map((id) => (names.rules.has(id) ? `${id} · ${t.msg(names.rules.get(id)!)}` : id)),
                      ].join("; ")}
                    </td>
                    <td>{t.msg(row.action)}</td>
                    <td>{row.referral}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}

/** "Document · section" for a rule's source. */
function sourceText(f: RuleFinding): string {
  return f.source.section ? `${f.source.document} · ${f.source.section}` : f.source.document;
}
