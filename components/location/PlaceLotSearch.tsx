"use client";

// "Search place or lot" on the home screen (T-8). Calls GET /api/search while typing
// (debounced) and lists ranked places and lots. A place sets the point; a lot sets the site
// polygon. Results outside the pilot area show the coverage limitation and cannot be chosen.

import { useEffect, useId, useState } from "react";

import { useT } from "@/components/i18n/I18nProvider";
import { StatusPill, Tag } from "@/components/ui";
import { apiErrorMessage } from "@/lib/api/client";
import { isSelectable, parseSearchQuery, searchUrl, type SearchResponse, type SearchResult } from "@/lib/geo/search";
import type { Msg } from "@/types";

/** Wait this long after the last keystroke before searching. */
const DEBOUNCE_MS = 250;

type Answer = { query: string; response: SearchResponse } | { query: string; error: Msg };

const labelOf = (r: SearchResult) => (r.kind === "place" ? r.name : r.lotNo);

export function PlaceLotSearch({ onSelect }: { onSelect: (result: SearchResult) => void }) {
  const t = useT();
  const id = useId();
  const [text, setText] = useState("");
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  /** The text filled in by choosing a result: not searched again. */
  const [chosenText, setChosenText] = useState<string | null>(null);

  const parsed = parseSearchQuery(text);
  const q = parsed.ok && text !== chosenText ? parsed.q : null;

  useEffect(() => {
    if (q === null) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(searchUrl(q), { signal: controller.signal });
        // A 429 from the edge rate limit has Vercel's own body, which may not be JSON (T-20).
        const body: unknown = await res.json().catch(() => null);
        setAnswer(
          res.ok
            ? { query: q, response: body as SearchResponse }
            : { query: q, error: apiErrorMessage(res.status, body) ?? { key: "search.unavailable" } },
        );
      } catch {
        if (!controller.signal.aborted) setAnswer({ query: q, error: { key: "search.unavailable" } });
      }
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [q]);

  const current = q !== null && answer?.query === q ? answer : null;
  const loading = q !== null && current === null;
  const results = current && "response" in current ? current.response.results : [];
  const showList = open && q !== null;

  function choose(r: SearchResult) {
    if (!isSelectable(r)) return;
    setText(labelOf(r));
    setChosenText(labelOf(r));
    setOpen(false);
    setActive(-1);
    onSelect(r);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (results.length === 0) return;
      e.preventDefault();
      setOpen(true);
      const step = e.key === "ArrowDown" ? 1 : -1;
      setActive((i) => (i + step + results.length) % results.length);
    } else if (e.key === "Enter" && showList && results[active]) {
      e.preventDefault();
      choose(results[active]);
    } else if (e.key === "Escape") {
      setOpen(false);
      setActive(-1);
    }
  }

  const listId = `${id}-list`;
  const hintId = `${id}-hint`;
  const optionId = (i: number) => `${id}-opt-${i}`;

  return (
    <div className="relative flex flex-col gap-1.5">
      <label className="field" htmlFor={`${id}-input`}>{t("ui.home.search")}</label>
      <input
        id={`${id}-input`}
        type="search"
        role="combobox"
        autoComplete="off"
        className="min-h-11 rounded-lg border border-[#B9CCD8] bg-white px-3 text-sm text-ink"
        placeholder={t("ui.home.search_placeholder")}
        value={text}
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-describedby={hintId}
        aria-activedescendant={showList && active >= 0 && active < results.length ? optionId(active) : undefined}
        onChange={(e) => {
          setText(e.target.value);
          setChosenText(null);
          setOpen(true);
          setActive(-1);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
      />
      <span id={hintId} className="text-xs text-muted" aria-live="polite">
        {text === chosenText
          ? null
          : q === null
          ? t("ui.home.search_hint")
          : loading
            ? t("ui.home.search_loading")
            : current && "error" in current
              ? t.msg(current.error)
              : results.length === 0
                ? t("ui.home.search_none")
                : t("ui.home.search_count", { count: results.length })}
      </span>

      <ul
        id={listId}
        role="listbox"
        aria-label={t("ui.home.search")}
        hidden={!showList || results.length === 0}
        className="card absolute inset-x-0 top-[76px] z-20 m-0 flex max-h-80 list-none flex-col overflow-y-auto p-1"
      >
        {results.map((r, i) => {
          const usable = isSelectable(r);
          return (
            <li
              key={r.id}
              id={optionId(i)}
              role="option"
              aria-selected={i === active}
              aria-disabled={!usable}
              // Keep focus in the input so the click lands before blur closes the list.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(r)}
              className={`flex flex-col gap-0.5 rounded-lg px-3 py-2 text-[13px] ${usable ? "cursor-pointer hover:bg-[#F0FAFA]" : "cursor-not-allowed opacity-80"} ${i === active ? "bg-[#F0FAFA]" : ""}`}
            >
              <span className="flex flex-wrap items-center gap-1.5">
                <strong className="text-sm text-ink">{labelOf(r)}</strong>
                <Tag>{t(r.kind === "place" ? "ui.home.search_place" : "ui.home.search_lot")}</Tag>
                {r.dataset.isDemo && <StatusPill status="demo">{t("ui.status.demo")}</StatusPill>}
              </span>
              <span className="text-xs text-muted">
                {r.kind === "lot" && r.mukim ? t("ui.home.search_lot_line", { mukim: r.mukim, district: r.district }) : r.district}, {r.state}
              </span>
              {r.inPilotArea === "no" && <span className="text-xs text-[#6E3D00]">{t.msg({ key: "geo.coverage.outside_pilot_area" })}</span>}
              {r.inPilotArea === "unknown" && <span className="text-xs text-muted">{t.msg({ key: "geo.coverage.mask_unavailable" })}</span>}
              {r.kind === "lot" && r.siteErrors.map((m, j) => <span key={j} className="text-xs text-[#6E3D00]">{t.msg(m)}</span>)}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
