import { notFound } from "next/navigation";

import { ComplianceView } from "@/components/results/ComplianceView";
import { pageMetadata } from "@/lib/i18n/metadata";
import { localeParam } from "@/lib/i18n/page";

export const generateMetadata = pageMetadata("ui.compliance.page_title");

export default async function CompliancePage({ params }: PageProps<"/[locale]/results/compliance">) {
  if (!(await localeParam(params))) notFound();
  return <ComplianceView />;
}
