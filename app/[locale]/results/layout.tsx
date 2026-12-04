import { notFound } from "next/navigation";
import { Suspense } from "react";

import { ResultLoading, ResultProvider } from "@/components/assessment/ResultProvider";
import { ResultsHeader } from "@/components/results/ResultsHeader";
import { ResultTabs } from "@/components/results/ResultTabs";
import { localeParam } from "@/lib/i18n/page";

// Every results tab renders the AssessmentResult named in the URL (`?a=` or `?saved=`). The
// provider loads it once in the browser and keeps it across tabs and language switches (T-17).
export default async function ResultsLayout({ children, params }: LayoutProps<"/[locale]/results">) {
  const locale = await localeParam(params);
  if (!locale) notFound();
  return (
    <main className="mx-auto box-border flex w-full max-w-[1320px] flex-1 flex-col gap-5 px-4 pb-10 pt-6 sm:px-7">
      <Suspense fallback={<ResultLoading />}>
        <ResultProvider fallbackHref="/suitability">
          <ResultsHeader />
          <ResultTabs />
          {children}
        </ResultProvider>
      </Suspense>
    </main>
  );
}
