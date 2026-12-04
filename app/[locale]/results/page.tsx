import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { ExplanationToggle, type ExplainRequest } from "@/components/results/ExplanationToggle";
import { Card, CheckIcon, Eyebrow, Meter, SectionTitle, StatCard, StatusPill, type StatusKind } from "@/components/ui";
import { buildFallback, type FallbackExplanation } from "@/lib/ai/fallback";
import { providerConfig } from "@/lib/ai/provider";
import { resultForPage } from "@/lib/geo/queries/page-result";
import { getTranslator } from "@/lib/i18n/catalogues";
import { localePath } from "@/lib/i18n/locales";
import { pageMetadata } from "@/lib/i18n/metadata";
import { localeParam } from "@/lib/i18n/page";

export const generateMetadata = pageMetadata("ui.results.page_title");

// Demo values until T-14 serves the AssessmentResult.
const ISSUES: { status: StatusKind; text: string; href: string; agency: string }[] = [
  { status: "does_not_meet", text: "issue_setback", href: "/results/compliance", agency: "PBT / JPS" },
  { status: "conditional", text: "issue_erosion", href: "/results/compliance", agency: "JPS" },
  { status: "conditional", text: "issue_works", href: "/results/checklist", agency: "JPS" },
  { status: "unknown", text: "issue_missing", href: "/data", agency: "JMG" },
];

type ExplanationProps =
  | { fallback: FallbackExplanation; request: ExplainRequest | null; placeholder?: undefined }
  | { placeholder: "failed"; fallback?: undefined; request?: undefined }
  | null;

/**
 * The explanation for the result in the URL (T-16): its template text, and the reference the card
 * sends to /api/explain for the AI version (only when an AI key is configured, so no request is
 * made otherwise). No result in the URL → `null`: the card shows its sample texts until T-17
 * renders the rest of this page from the result. A result that cannot be loaded → "failed".
 */
async function explanationFor(searchParams: Record<string, string | string[] | undefined>): Promise<ExplanationProps> {
  const ref: ExplainRequest | null =
    typeof searchParams.saved === "string" ? { saved: searchParams.saved } : typeof searchParams.a === "string" ? { a: searchParams.a } : null;
  if (!ref) return null;
  const page = await resultForPage(searchParams);
  if (!page.ok) return { placeholder: "failed" };
  return { fallback: buildFallback(page.result), request: providerConfig() ? ref : null };
}

/** Reads the URL, so it renders inside a Suspense boundary (Next.js 16 Cache Components). */
async function Explanation({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const explanation = await explanationFor(await searchParams);
  return <ExplanationToggle {...(explanation ?? {})} />;
}

export default async function ResultsSummaryPage({ params, searchParams }: PageProps<"/[locale]/results">) {
  const locale = await localeParam(params);
  if (!locale) notFound();
  const t = getTranslator(locale);
  return (
    <>
      <section aria-label={t("ui.results.key_results")} className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-4">
        <StatCard label={t("ui.results.vulnerability")} value="2.84">
          <StatusPill status="unknown" className="self-start">{t("ui.results.unclassified")}</StatusPill>
          <span className="text-xs text-muted">{t("ui.results.ncvi_scale")}</span>
        </StatCard>
        <StatCard label={t("ui.results.dsi")} value="56.7%">
          <StatusPill status="unknown" className="self-start">{t("ui.results.preliminary_partial")}</StatusPill>
          <span className="text-xs text-muted">{t("ui.results.no_class_mapping")}</span>
        </StatCard>
        <StatCard label={t("ui.results.coverage")} value="78.9%">
          <Meter pct={78.9} label={t("ui.results.coverage")} />
          <span className="text-xs text-muted">{t("ui.results.coverage_counts", { assessed: 6, insufficient: 2, na: 1 })}</span>
        </StatCard>
        <Card className="flex flex-col gap-2">
          <Eyebrow>{t("ui.results.prohibition")}</Eyebrow>
          <span className="flex items-center gap-2 text-lg font-bold text-[var(--color-ok-fg)]"><CheckIcon size={22} />{t("ui.results.none_verified")}</span>
          <StatusPill status="unresolved" className="self-start">{t("ui.results.rules_unresolved", { count: 3 })}</StatusPill>
          <span className="text-xs text-muted">{t("ui.results.draft_cannot_prohibit")}</span>
        </Card>
      </section>

      <div className="flex flex-wrap gap-5">
        <Card as="section" className="flex min-w-0 flex-[999_1_560px] flex-col gap-1">
          <div className="mb-2 flex flex-col gap-1.5 rounded-[10px] border border-line bg-panel px-4 py-3.5">
            <Eyebrow>{t("ui.results.overall")}</Eyebrow>
            <strong className="text-[17px] text-navy">{t("ui.results.overall_value")}</strong>
            <span className="text-[13px] leading-normal text-body">{t("ui.results.overall_reason")}</span>
          </div>
          <SectionTitle className="mb-1 mt-2">{t("ui.results.key_issues")}</SectionTitle>
          {ISSUES.map((i, n) => (
            <div key={i.text} className={`flex items-start gap-3 py-3 text-sm leading-snug ${n < ISSUES.length - 1 ? "border-b border-hair" : ""}`}>
              <StatusPill status={i.status}>{t(`ui.status.${i.status}`)}</StatusPill>
              <span className="flex-1">{t(`ui.results.${i.text}`)}</span>
              <Link href={localePath(locale, i.href)} className="text-[13px] font-semibold">{i.agency}</Link>
            </div>
          ))}
        </Card>
        <Suspense fallback={<ExplanationToggle placeholder="loading" />}>
          <Explanation searchParams={searchParams} />
        </Suspense>
      </div>
    </>
  );
}
