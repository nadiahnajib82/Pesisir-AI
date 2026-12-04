"use client";

// Submission checklist (T-17): the ChecklistItems in their three groups. An item is "required"
// only when a verified rule applies; "to confirm" is never shown as "not required".

import { useResult } from "@/components/assessment/ResultProvider";
import { useT } from "@/components/i18n/I18nProvider";
import { Card, Notice, SectionTitle, StatusPill, Tag, type StatusKind } from "@/components/ui";
import type { ChecklistGroup, ChecklistItem } from "@/types";

const GROUPS: { group: ChecklistGroup; pill: StatusKind; pillKey: string }[] = [
  { group: "required", pill: "info", pillKey: "ui.checklist.items" },
  { group: "conditional", pill: "conditional", pillKey: "ui.checklist.conditional_pill" },
  { group: "to_confirm", pill: "unresolved", pillKey: "ui.checklist.to_confirm_pill" },
];

export function ChecklistView() {
  const t = useT();
  const { result } = useResult();
  if (!result.compliance) return <Notice>{t("ui.results.module1_only")}</Notice>;

  return (
    <>
      <p className="m-0 max-w-[860px] text-sm leading-normal text-body">
        {t("ui.checklist.intro_before")} <strong>{t("ui.checklist.intro_required")}</strong> {t("ui.checklist.intro_after")}
      </p>
      <p className="m-0 text-xs text-muted">{t("ui.checklist.ticks_note")}</p>
      {GROUPS.map(({ group, pill, pillKey }) => {
        const items = result.checklist.filter((i) => i.group === group);
        return (
          <Card as="section" key={group} className="flex flex-col" aria-labelledby={`group-${group}`}>
            <div className="mb-1.5 flex flex-wrap items-center gap-2.5">
              <SectionTitle id={`group-${group}`}>{t(`checklist.group.${group}`)}</SectionTitle>
              <StatusPill status={pill}>{t(pillKey, { count: items.length })}</StatusPill>
            </div>
            {items.length === 0 ? (
              <p className="m-0 border-t border-hair py-4 text-sm text-muted">{t(group === "required" ? "ui.checklist.no_verified" : "ui.checklist.none")}</p>
            ) : (
              items.map((item) => <ItemRow key={item.id} item={item} />)
            )}
          </Card>
        );
      })}
    </>
  );
}

function ItemRow({ item }: { item: ChecklistItem }) {
  const t = useT();
  const status: StatusKind = item.group === "to_confirm" ? (item.applicability === "unknown" ? "unresolved" : "unknown") : item.verification === "verified" ? "verified" : "draft";
  const statusKey = item.group === "to_confirm" ? "ui.status.unresolved" : item.verification === "verified" ? "ui.status.verified_rule" : "ui.status.draft_rule";
  const source = item.source.section ? `${item.source.document} · ${item.source.section}` : item.source.document;
  return (
    <label data-fact={`item:${item.id}`} data-value={item.group} className="flex items-start gap-3.5 border-t border-hair py-4">
      <input type="checkbox" className="mt-0.5 h-5 w-5 flex-none accent-teal" aria-label={t("ui.checklist.mark_done", { item: t.msg(item.title) })} />
      <span className="flex-1">
        <span className="flex flex-wrap items-center gap-2">
          <strong className="text-[15px]">{t.msg(item.title)}</strong>
          <Tag>{item.agency}</Tag>
          <StatusPill status={status}>{t(statusKey)}</StatusPill>
        </span>
        <span className="mt-1.5 grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-x-5 gap-y-1 text-xs text-muted">
          <span><b className="font-semibold text-body">{t("ui.checklist.trigger")}</b> {t.msg(item.trigger)}</span>
          <span><b className="font-semibold text-body">{t("ui.checklist.applies")}</b> {t(`ui.checklist.applies_${item.applicability}`)}</span>
          <span>
            <b className="font-semibold text-body">{t("ui.checklist.source")}</b>{" "}
            {item.source.url ? <a href={item.source.url} rel="noopener noreferrer" target="_blank">{source}</a> : source} · {item.ruleId}
          </span>
        </span>
      </span>
    </label>
  );
}
