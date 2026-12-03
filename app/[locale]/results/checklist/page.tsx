import { notFound } from "next/navigation";

import { Card, Notice, SampleRowsNote, SectionTitle, StatusPill, Tag, type StatusKind } from "@/components/ui";
import type { Translator } from "@/lib/i18n/format";
import { getTranslator } from "@/lib/i18n/catalogues";
import { pageMetadata } from "@/lib/i18n/metadata";
import { localeParam } from "@/lib/i18n/page";

export const generateMetadata = pageMetadata("ui.checklist.page_title");

// Sample items until T-13/T-14 serve the checklist. Free text stays English (lang="en").
interface Item { title: string; agency: string; status: StatusKind; statusKey: string; trigger: string; applies: string; source: string }

const CONDITIONAL: Item[] = [
  { title: "Coastal engineering / hydraulic study", agency: "JPS", status: "draft", statusKey: "ui.status.draft_rule", trigger: "coastal engineering works selected", applies: "yes", source: "JPS coastal engineering guidance" },
  { title: "Drainage and stormwater assessment", agency: "JPS / PBT", status: "draft", statusKey: "ui.status.draft_rule", trigger: "drainage outfall to sea", applies: "yes", source: "[Source TBC]" },
  { title: "Ecological assessment and consultation", agency: "Environmental agency", status: "draft", statusKey: "ui.status.draft_rule", trigger: "mangrove within 500 m", applies: "yes", source: "[Source TBC]" },
  { title: "Development Proposal Report (LCP)", agency: "PBT / PLANMalaysia", status: "draft", statusKey: "ui.status.draft_rule", trigger: "planning application, where applicable", applies: "yes", source: "Act 172 · [section TBC]" },
];

const TO_CONFIRM: Item[] = [
  { title: "Coastal erosion assessment", agency: "JPS", status: "unresolved", statusKey: "ui.status.unresolved", trigger: "erosion on adjacent segment", applies: "unknown · confirm with JPS", source: "[Source TBC]" },
  { title: "EIA screening", agency: "JAS", status: "unresolved", statusKey: "ui.status.unresolved", trigger: "activity may be prescribed", applies: "unknown · not every coastal project needs an EIA", source: "[Source TBC]" },
  { title: "Geological / geotechnical assessment", agency: "JMG", status: "unknown", statusKey: "ui.status.data_missing", trigger: "geology layer not loaded", applies: "unknown", source: "[Source TBC]" },
];

function ItemRow({ item, t }: { item: Item; t: Translator }) {
  return (
    <label className="flex items-start gap-3.5 border-t border-hair py-4">
      <input type="checkbox" className="mt-0.5 h-5 w-5 flex-none accent-teal" />
      <span className="flex-1">
        <span className="flex flex-wrap items-center gap-2">
          <strong lang="en" className="text-[15px]">{item.title}</strong>
          <Tag>{item.agency}</Tag>
          <StatusPill status={item.status}>{t(item.statusKey)}</StatusPill>
        </span>
        <span className="mt-1.5 grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-x-5 gap-y-1 text-xs text-muted">
          <span><b className="font-semibold text-body">{t("ui.checklist.trigger")}</b> <span lang="en">{item.trigger}</span></span>
          <span><b className="font-semibold text-body">{t("ui.checklist.applies")}</b> <span lang="en">{item.applies}</span></span>
          <span><b className="font-semibold text-body">{t("ui.checklist.source")}</b> <span lang="en">{item.source}</span></span>
        </span>
      </span>
    </label>
  );
}

export default async function ChecklistPage({ params }: PageProps<"/[locale]/results/checklist">) {
  const locale = await localeParam(params);
  if (!locale) notFound();
  const t = getTranslator(locale);
  return (
    <>
      <p className="m-0 max-w-[860px] text-sm leading-normal text-body">{t("ui.checklist.intro_before")} <strong>{t("ui.checklist.intro_required")}</strong> {t("ui.checklist.intro_after")}</p>

      <Card as="section" className="flex flex-col gap-1">
        <div className="mb-2.5 flex flex-wrap items-center gap-2.5"><SectionTitle>{t("ui.checklist.required")}</SectionTitle><StatusPill status="info">{t("ui.checklist.items", { count: 0 })}</StatusPill></div>
        <Notice>{t("ui.checklist.no_verified")}</Notice>
      </Card>

      <SampleRowsNote locale={locale} text={t("ui.common.sample_rows")} />

      <Card as="section" className="flex flex-col">
        <div className="mb-1.5 flex flex-wrap items-center gap-2.5"><SectionTitle>{t("ui.checklist.conditional")}</SectionTitle><StatusPill status="conditional">{t("ui.checklist.conditional_pill", { count: CONDITIONAL.length })}</StatusPill></div>
        {CONDITIONAL.map((i) => <ItemRow key={i.title} item={i} t={t} />)}
      </Card>

      <Card as="section" className="flex flex-col">
        <div className="mb-1.5 flex flex-wrap items-center gap-2.5"><SectionTitle>{t("ui.checklist.to_confirm")}</SectionTitle><StatusPill status="unresolved">{t("ui.checklist.to_confirm_pill", { count: TO_CONFIRM.length })}</StatusPill></div>
        {TO_CONFIRM.map((i) => <ItemRow key={i.title} item={i} t={t} />)}
      </Card>
    </>
  );
}
