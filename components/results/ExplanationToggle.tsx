"use client";

// Plain-language explanation (ARCHITECTURE.md §10; T-16).
//
// The template text (lib/ai/fallback) comes from the server with the page, so it is complete
// without AI. The card then asks /api/explain for an AI version in the reader's language; if one
// passes the server's checks it is shown with an "AI-generated" label, and the reader can switch
// back to the standard text. Any failure leaves the standard text in place, with T-20's notice
// when the daily AI limit was the reason. The card is only rendered once the result is loaded
// (components/assessment/ResultProvider), so it never shows sample figures.

import { useEffect, useState } from "react";

import { useT } from "@/components/i18n/I18nProvider";
import { Card, SectionTitle, StatusPill } from "@/components/ui";
import { renderFallback, type FallbackExplanation } from "@/lib/ai/fallback";
import type { ExplainResponse } from "@/lib/ai/response";
import type { Msg } from "@/types";

export type ExplainRequest = { a: string } | { saved: string };

/** AI text is kept with the language and result it was made for, and shown only while both still match. */
type AiState = { status: "loading" } | { status: "ready"; text: string; locale: string; key: string } | { status: "unavailable"; notice?: Msg };

export function ExplanationToggle({
  fallback,
  request = null,
}: {
  fallback: FallbackExplanation;
  /** Where to ask for the AI version. `null` when AI is not configured: no request is made. */
  request?: ExplainRequest | null;
}) {
  const t = useT();
  const [ai, setAi] = useState<AiState>(() => (request ? { status: "loading" } : { status: "unavailable" }));
  const [mode, setMode] = useState<"ai" | "std">("std");
  const locale = t.locale;
  const requestKey = request ? JSON.stringify(request) : null;

  useEffect(() => {
    if (requestKey === null) return;
    const controller = new AbortController();
    fetch("/api/explain", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ locale, ...JSON.parse(requestKey) }),
      signal: controller.signal,
    })
      .then((res) => (res.ok ? (res.json() as Promise<ExplainResponse>) : null))
      .then((body) => {
        if (body?.source === "ai" && typeof body.text === "string" && body.text.trim()) {
          setAi({ status: "ready", text: body.text.trim(), locale, key: requestKey });
          setMode("ai");
        } else setAi({ status: "unavailable", notice: body && "notice" in body ? body.notice : undefined });
      })
      .catch(() => {
        if (!controller.signal.aborted) setAi({ status: "unavailable" });
      });
    return () => controller.abort();
  }, [requestKey, locale]);

  const aiCurrent = ai.status === "ready" && ai.locale === locale && ai.key === requestKey;
  const aiPending = ai.status === "loading" || (ai.status === "ready" && !aiCurrent);
  const aiReady = aiCurrent;
  const showAi = mode === "ai" && aiReady;
  const btn = (on: boolean) => `min-h-9 px-3 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50 ${on ? "bg-navy text-white" : "bg-white text-body"}`;

  return (
    <Card as="section" className="flex flex-[1_1_360px] flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <SectionTitle>{t("ui.explanation.title")}</SectionTitle>
        <div role="group" aria-label={t("ui.explanation.source")} className="flex overflow-hidden rounded-lg border border-[#B9CCD8]">
          <button type="button" aria-pressed={showAi} disabled={!aiReady} className={btn(showAi)} onClick={() => setMode("ai")}>{t("ui.explanation.ai")}</button>
          <button type="button" aria-pressed={!showAi} className={btn(!showAi)} onClick={() => setMode("std")}>{t("ui.explanation.standard")}</button>
        </div>
      </div>
      {showAi ? (
        <>
          <StatusPill status="info" className="self-start">{t("ui.explanation.ai_pill")}</StatusPill>
          {aiCurrent && ai.status === "ready" && ai.text.split(/\n\s*\n/).map((p, i) => <p key={i} className="m-0 text-sm leading-relaxed text-body">{p.trim()}</p>)}
        </>
      ) : (
        <>
          <StatusPill status="not_applicable" className="self-start">{t("ui.explanation.standard_pill")}</StatusPill>
          {renderFallback(fallback, t.msg).map((p, i) => <p key={i} className="m-0 text-sm leading-relaxed text-body">{p}</p>)}
          {aiPending && <p role="status" className="m-0 text-xs text-muted">{t("ui.explanation.ai_loading")}</p>}
          {request && ai.status === "unavailable" && <p role="status" className="m-0 text-xs text-muted">{ai.notice ? t.msg(ai.notice) : t("ui.explanation.ai_unavailable")}</p>}
        </>
      )}
      <p className="m-0 text-xs text-muted">{t("ui.explanation.footnote")}</p>
    </Card>
  );
}
