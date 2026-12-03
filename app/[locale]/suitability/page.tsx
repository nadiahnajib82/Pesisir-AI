import { SuitabilityWorkspace } from "@/components/assessment/SuitabilityWorkspace";
import { pageMetadata } from "@/lib/i18n/metadata";

export const generateMetadata = pageMetadata("ui.suitability.page_title");

export default function SuitabilityPage() {
  return <SuitabilityWorkspace />;
}
