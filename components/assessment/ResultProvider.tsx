"use client";

// Gives every results screen the AssessmentResult named in the URL (T-17).
//
// The reference (`?a=` or `?saved=`) is read from the URL, and the result comes from
// lib/client/assessment-store: fetched once, then reused when the reader changes tab or switches
// EN ↔ BM, so the assessment is not run again. While it loads, or if it cannot be loaded, the
// children are not rendered: no screen ever shows sample figures in place of a result.

import { useSearchParams } from "next/navigation";
import { createContext, useContext, useEffect, useState } from "react";

import { useT } from "@/components/i18n/I18nProvider";
import { ButtonLink, Card, Notice } from "@/components/ui";
import { loadResult, peekResult, refFromSearch, refKey, rememberCurrent, type ResultRef, type SavedInfo } from "@/lib/client/assessment-store";
import { localePath } from "@/lib/i18n/locales";
import type { AssessmentResult, Msg } from "@/types";

export interface ResultContextValue {
  result: AssessmentResult;
  ref: ResultRef;
  saved?: SavedInfo;
}

const ResultContext = createContext<ResultContextValue | null>(null);

/** The result of the screen being shown. Only inside <ResultProvider>. */
export function useResult(): ResultContextValue {
  const value = useContext(ResultContext);
  if (!value) throw new Error("useResult() needs a <ResultProvider> above it");
  return value;
}

type State =
  | { status: "loading"; key: string }
  | { status: "ready"; key: string; value: ResultContextValue }
  | { status: "failed"; key: string; errors: Msg[] };

/** The first state for a reference: ready at once when the result is already in memory (tab or language switch). */
function initial(ref: ResultRef): State {
  const hit = peekResult(ref);
  return hit ? { status: "ready", key: refKey(ref), value: { ref, ...hit } } : { status: "loading", key: refKey(ref) };
}

/**
 * `standalone`: the page has no <main> of its own around the provider (the vulnerability screen),
 * so the loading and error states get one.
 */
export function ResultProvider({ children, fallbackHref = "/", standalone = false }: { children: React.ReactNode; fallbackHref?: string; standalone?: boolean }) {
  const params = useSearchParams();
  const ref = refFromSearch(params.toString());
  if (!ref) return <Frame standalone={standalone}><NoResult /></Frame>;
  // Keyed by the reference: a new result in the URL starts a fresh load.
  return <LoadedResult key={refKey(ref)} initialRef={ref} fallbackHref={fallbackHref} standalone={standalone}>{children}</LoadedResult>;
}

/** The page frame for loading and error states on a page without its own <main>. */
export function Frame({ standalone, children }: { standalone: boolean; children: React.ReactNode }) {
  if (!standalone) return <>{children}</>;
  return <main className="mx-auto box-border flex w-full max-w-[1320px] flex-1 flex-col gap-5 px-4 pb-10 pt-6 sm:px-7">{children}</main>;
}

function LoadedResult({ initialRef, fallbackHref, standalone, children }: { initialRef: ResultRef; fallbackHref: string; standalone: boolean; children: React.ReactNode }) {
  const [resultRef] = useState(initialRef);
  const [state, setState] = useState<State>(() => initial(resultRef));

  // The header's result links follow the result on screen.
  useEffect(() => {
    if (state.status === "ready") rememberCurrent(resultRef);
  }, [state.status, resultRef]);

  useEffect(() => {
    if (state.status === "ready") return;
    let live = true;
    loadResult(resultRef).then((outcome) => {
      if (!live) return;
      setState(
        outcome.ok
          ? { status: "ready", key: refKey(resultRef), value: { ref: resultRef, result: outcome.result, ...(outcome.saved ? { saved: outcome.saved } : {}) } }
          : { status: "failed", key: refKey(resultRef), errors: outcome.errors },
      );
    });
    return () => {
      live = false;
    };
  }, [resultRef, state.status]);

  if (state.status === "loading") return <Frame standalone={standalone}><ResultLoading /></Frame>;
  if (state.status === "failed") return <Frame standalone={standalone}><ResultMessage errors={state.errors} href={fallbackHref} /></Frame>;
  return <ResultContext.Provider value={state.value}>{children}</ResultContext.Provider>;
}

export function ResultLoading() {
  const t = useT();
  return (
    <Card as="section" className="flex flex-col gap-2" aria-busy="true">
      <p role="status" className="m-0 text-sm text-muted">{t("ui.results.loading")}</p>
    </Card>
  );
}

function ResultMessage({ errors, href }: { errors: Msg[]; href: string }) {
  const t = useT();
  return (
    <Card as="section" className="flex flex-col items-start gap-3">
      <Notice tone="warning" role="alert">
        {errors.map((e, i) => <span key={i} className="block">{t.msg(e)}</span>)}
      </Notice>
      <ButtonLink href={localePath(t.locale, href)}>{t("ui.results.start_again")}</ButtonLink>
    </Card>
  );
}

/** Opened without a result (e.g. from the header before any assessment): say so, without an error. */
function NoResult() {
  const t = useT();
  return (
    <Card as="section" className="flex flex-col items-start gap-3">
      <p className="m-0 text-sm text-body">{t("ui.results.none_open")}</p>
      <ButtonLink variant="primary" href={localePath(t.locale, "/")}>{t("ui.results.start_again")}</ButtonLink>
    </Card>
  );
}
