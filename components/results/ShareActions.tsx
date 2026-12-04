"use client";

// Sharing a result (T-17, T-14): copy a link, or save it.
// - A share link carries the inputs (`?a=`) and recomputes the same result when opened; nothing
//   is stored. It is the default.
// - Saving stores the inputs and result (never the notes) for the retention period and gives a
//   short `?saved=` link: for sites too large for a link, or a result that must not change.

import { useRouter } from "next/navigation";
import { useState } from "react";

import { useT } from "@/components/i18n/I18nProvider";
import { Button, Notice } from "@/components/ui";
import { loadResult, refQuery, saveAssessment, type ResultRef, type SavedInfo } from "@/lib/client/assessment-store";
import { localePath } from "@/lib/i18n/locales";
import { formatDate } from "@/lib/i18n/numbers";
import type { AssessmentInput, Msg } from "@/types";

type Status = { kind: "idle" } | { kind: "copied" } | { kind: "copy_failed"; url: string } | { kind: "saving" } | { kind: "error"; errors: Msg[] };

export function ShareActions({ path, resultRef, saved, input }: { path: string; resultRef: ResultRef; saved?: SavedInfo; input: AssessmentInput }) {
  const t = useT();
  const router = useRouter();
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  async function copy() {
    const url = `${window.location.origin}${localePath(t.locale, path)}?${refQuery(resultRef)}`;
    try {
      await navigator.clipboard.writeText(url);
      setStatus({ kind: "copied" });
    } catch {
      setStatus({ kind: "copy_failed", url });
    }
  }

  async function save() {
    setStatus({ kind: "saving" });
    const outcome = await saveAssessment(input);
    if (!outcome.ok) return setStatus({ kind: "error", errors: outcome.errors });
    // Read the saved copy (the server recomputed it when saving) before switching links, so the
    // page opens straight on it instead of showing "loading" first.
    const saved = await loadResult({ saved: outcome.saved.id });
    if (!saved.ok) return setStatus({ kind: "error", errors: saved.errors });
    setStatus({ kind: "idle" });
    router.replace(`${localePath(t.locale, path)}?${refQuery({ saved: outcome.saved.id })}`, { scroll: false });
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2.5">
        <Button onClick={copy}>{t("ui.share.copy_link")}</Button>
        {saved ? (
          <span className="text-[13px] text-muted">{t("ui.share.saved_until", { date: formatDate(saved.expiresAt, t.locale) })}</span>
        ) : (
          <Button onClick={save} disabled={status.kind === "saving"}>{t(status.kind === "saving" ? "ui.share.saving" : "ui.share.save")}</Button>
        )}
      </div>
      <div aria-live="polite">
        {status.kind === "copied" && <Notice tone="success" role="status">{t(saved ? "ui.share.copied_saved" : "ui.share.copied")}</Notice>}
        {status.kind === "copy_failed" && (
          <Notice role="status">
            <label className="flex flex-col gap-1">
              {t("ui.share.copy_manually")}
              <input readOnly value={status.url} className="w-full rounded border border-line bg-white px-2 py-1 text-xs" onFocus={(e) => e.currentTarget.select()} />
            </label>
          </Notice>
        )}
        {status.kind === "error" && <Notice tone="warning" role="alert">{status.errors.map((e, i) => <span key={i} className="block">{t.msg(e)}</span>)}</Notice>}
        {!saved && status.kind === "idle" && <p className="m-0 text-xs text-muted">{t("ui.share.save_note")}</p>}
      </div>
    </div>
  );
}
