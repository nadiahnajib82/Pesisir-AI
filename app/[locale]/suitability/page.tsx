import { Suspense } from "react";

import { SuitabilityWorkspace } from "@/components/assessment/SuitabilityWorkspace";
import { pageMetadata } from "@/lib/i18n/metadata";

export const generateMetadata = pageMetadata("ui.suitability.page_title");

export default function SuitabilityPage() {
  // The form reads its starting inputs from `?a=`, which needs a Suspense boundary (Cache Components).
  return (
    <Suspense>
      <SuitabilityWorkspace />
    </Suspense>
  );
}
