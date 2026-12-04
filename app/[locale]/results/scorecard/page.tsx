import { notFound } from "next/navigation";

import { ScorecardView } from "@/components/results/ScorecardView";
import { pageMetadata } from "@/lib/i18n/metadata";
import { localeParam } from "@/lib/i18n/page";

export const generateMetadata = pageMetadata("ui.scorecard.page_title");

export default async function ScorecardPage({ params }: PageProps<"/[locale]/results/scorecard">) {
  if (!(await localeParam(params))) notFound();
  return <ScorecardView />;
}
