"use client";

import { useT } from "@/components/i18n/I18nProvider";
import { Button } from "@/components/ui";

export function PrintButton() {
  const t = useT();
  return (
    <Button variant="primary" onClick={() => window.print()}>
      {t("ui.common.print")}
    </Button>
  );
}
