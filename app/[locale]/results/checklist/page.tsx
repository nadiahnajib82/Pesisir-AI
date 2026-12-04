import { notFound } from "next/navigation";

import { ChecklistView } from "@/components/results/ChecklistView";
import { pageMetadata } from "@/lib/i18n/metadata";
import { localeParam } from "@/lib/i18n/page";

export const generateMetadata = pageMetadata("ui.checklist.page_title");

export default async function ChecklistPage({ params }: PageProps<"/[locale]/results/checklist">) {
  if (!(await localeParam(params))) notFound();
  return <ChecklistView />;
}
