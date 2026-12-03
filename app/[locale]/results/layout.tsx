import { notFound } from "next/navigation";

import { ResultsHeader } from "@/components/results/ResultsHeader";
import { ResultTabs } from "@/components/results/ResultTabs";
import { getTranslator } from "@/lib/i18n/catalogues";
import { localeParam } from "@/lib/i18n/page";

export default async function ResultsLayout({ children, params }: LayoutProps<"/[locale]/results">) {
  const locale = await localeParam(params);
  if (!locale) notFound();
  return (
    <main className="mx-auto box-border flex w-full max-w-[1320px] flex-1 flex-col gap-5 px-4 pb-10 pt-6 sm:px-7">
      <ResultsHeader t={getTranslator(locale)} />
      <ResultTabs />
      {children}
    </main>
  );
}
