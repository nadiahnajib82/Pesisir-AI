"use client";

import { useState } from "react";

import { useT } from "@/components/i18n/I18nProvider";
import { Card, SectionTitle, StatusPill } from "@/components/ui";

// Sample texts until T-16 serves the explanation.
export function ExplanationToggle() {
  const t = useT();
  const [mode, setMode] = useState<"ai" | "std">("ai");
  const btn = (on: boolean) => `min-h-9 px-3 text-xs font-semibold ${on ? "bg-navy text-white" : "bg-white text-body"}`;
  return (
    <Card as="section" className="flex flex-[1_1_360px] flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <SectionTitle>{t("ui.explanation.title")}</SectionTitle>
        <div role="group" aria-label={t("ui.explanation.source")} className="flex overflow-hidden rounded-lg border border-[#B9CCD8]">
          <button type="button" aria-pressed={mode === "ai"} className={btn(mode === "ai")} onClick={() => setMode("ai")}>{t("ui.explanation.ai")}</button>
          <button type="button" aria-pressed={mode === "std"} className={btn(mode === "std")} onClick={() => setMode("std")}>{t("ui.explanation.standard")}</button>
        </div>
      </div>
      {mode === "ai" ? (
        <>
          <StatusPill status="info" className="self-start">{t("ui.explanation.ai_pill")}</StatusPill>
          <p className="m-0 text-sm leading-relaxed text-body">{t("ui.explanation.ai_sample")}</p>
        </>
      ) : (
        <>
          <StatusPill status="not_applicable" className="self-start">{t("ui.explanation.standard_pill")}</StatusPill>
          <p className="m-0 text-sm leading-relaxed text-body">{t("ui.explanation.standard_sample")}</p>
        </>
      )}
      <p className="m-0 text-xs text-muted">{t("ui.explanation.footnote")}</p>
    </Card>
  );
}
