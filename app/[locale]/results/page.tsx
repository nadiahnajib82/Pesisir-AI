import { notFound } from "next/navigation";

import { SummaryView } from "@/components/results/SummaryView";
import { aiConfigured } from "@/lib/ai/provider";
import { pageMetadata } from "@/lib/i18n/metadata";
import { localeParam } from "@/lib/i18n/page";

export const generateMetadata = pageMetadata("ui.results.page_title");

export default async function ResultsSummaryPage({ params }: PageProps<"/[locale]/results">) {
  if (!(await localeParam(params))) notFound();
  // The browser asks /api/explain for an AI version only when AI is switched on (T-16, T-20).
  return <SummaryView aiEnabled={aiConfigured()} />;
}
