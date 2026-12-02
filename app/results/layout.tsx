import { ResultsHeader } from "@/components/mock";
import { ResultTabs } from "@/components/ResultTabs";

export default function ResultsLayout({ children }: LayoutProps<"/results">) {
  return (
    <main className="mx-auto box-border flex w-full max-w-[1320px] flex-1 flex-col gap-5 px-4 pb-10 pt-6 sm:px-7">
      <ResultsHeader />
      <ResultTabs />
      {children}
    </main>
  );
}
