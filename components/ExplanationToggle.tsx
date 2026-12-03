"use client";

import { useState } from "react";

export function ExplanationToggle() {
  const [mode, setMode] = useState<"ai" | "std">("ai");
  const btn = (on: boolean) => `min-h-9 px-3 text-xs font-semibold ${on ? "bg-navy text-white" : "bg-white text-body"}`;
  return (
    <section className="card flex flex-[1_1_360px] flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <h2 className="m-0 font-display text-lg font-semibold">Plain-language explanation</h2>
        <div role="group" aria-label="Explanation source" className="flex overflow-hidden rounded-lg border border-[#B9CCD8]">
          <button type="button" aria-pressed={mode === "ai"} className={btn(mode === "ai")} onClick={() => setMode("ai")}>AI</button>
          <button type="button" aria-pressed={mode === "std"} className={btn(mode === "std")} onClick={() => setMode("std")}>Standard text</button>
        </div>
      </div>
      {mode === "ai" ? (
        <>
          <span className="pill pill-info self-start">AI-generated from the results above</span>
          <p className="m-0 text-sm leading-relaxed text-body">This tourism site sits on a shoreline that is already eroding, and part of it falls inside the proposed setback from the coast. The suitability score is a partial, early result because geology and hazard information is missing. Before applying, talk to JPS about erosion and the setback, and expect a coastal hydraulic study for the planned jetty.</p>
        </>
      ) : (
        <>
          <span className="pill pill-unk self-start">Standard text · works without AI</span>
          <p className="m-0 text-sm leading-relaxed text-body">DSI 56.7% (preliminary) with 78.9% coverage. 1 criterion does not meet requirements: coastal setback. 3 criteria are conditional. 2 criteria lack information: geology, hazard exposure. No verified prohibition applies. 3 rules are unresolved.</p>
        </>
      )}
      <p className="m-0 text-xs text-muted">Explanations never change scores, add requirements or fill missing data.</p>
    </section>
  );
}
