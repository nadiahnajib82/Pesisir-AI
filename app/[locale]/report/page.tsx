import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Frame, ResultLoading, ResultProvider } from "@/components/assessment/ResultProvider";
import { ReportView } from "@/components/report/ReportView";
import { pageMetadata } from "@/lib/i18n/metadata";
import { localeParam } from "@/lib/i18n/page";

export const generateMetadata = pageMetadata("ui.report.page_title");

/**
 * The A4 report for the result in the URL (`?a=` or `?saved=`): the same AssessmentResult the
 * screens show, loaded through the same store, in the chosen language (T-17, ARCHITECTURE.md §12).
 */
export default async function ReportPage({ params }: PageProps<"/[locale]/report">) {
  if (!(await localeParam(params))) notFound();
  return (
    <Suspense fallback={<Frame standalone><ResultLoading /></Frame>}>
      <ResultProvider fallbackHref="/" standalone>
        <ReportView />
      </ResultProvider>
    </Suspense>
  );
}
