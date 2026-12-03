"use client";

import { useT } from "@/components/i18n/I18nProvider";
import { Button } from "@/components/ui";
import { MIN_CORNERS, type DrawAction, type DrawState } from "@/lib/map/draw";

/** Draw / finish, edit / done, undo, clear. Every map gesture also has a button here. */
export function DrawToolbar({ state, dispatch }: { state: DrawState; dispatch: (a: DrawAction) => void }) {
  const t = useT();
  const drawing = state.mode === "drawing";
  const editing = state.mode === "editing";
  return (
    <div role="toolbar" aria-label={t("ui.map.tools")} className="flex flex-wrap gap-1 rounded-xl border border-line bg-white p-1 shadow-[0_4px_14px_rgba(11,59,92,.12)]">
      {drawing ? (
        <>
          <Button variant="primary" onClick={() => dispatch({ type: "finish" })} disabled={state.vertices.length < MIN_CORNERS}>{t("ui.map.finish")}</Button>
          <Button onClick={() => dispatch({ type: "undo" })} disabled={state.vertices.length === 0}>{t("ui.map.undo")}</Button>
        </>
      ) : editing ? (
        <Button variant="primary" onClick={() => dispatch({ type: "done" })}>{t("ui.map.done")}</Button>
      ) : (
        <>
          <Button variant={state.closed ? "secondary" : "primary"} onClick={() => dispatch({ type: "start" })}>{t("ui.map.draw")}</Button>
          <Button onClick={() => dispatch({ type: "edit" })} disabled={!state.closed}>{t("ui.map.edit")}</Button>
        </>
      )}
      <Button onClick={() => dispatch({ type: "clear" })} disabled={state.vertices.length === 0}>{t("ui.map.clear")}</Button>
      <Button disabled title={t("ui.map.upload_soon")} aria-describedby="upload-soon">{t("ui.map.upload")}</Button>
      <span id="upload-soon" className="sr-only">{t("ui.map.upload_soon")}</span>
    </div>
  );
}
