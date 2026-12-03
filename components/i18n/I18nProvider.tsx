"use client";

// Gives Client Components the active locale's catalogue. The server passes only that one
// catalogue, so the other language never reaches the browser.

import { createContext, useContext, useMemo } from "react";

import { translator, type Catalogue, type Translator } from "@/lib/i18n/format";
import type { Locale } from "@/lib/i18n/locales";

const I18nContext = createContext<Translator | null>(null);

export function I18nProvider({ locale, catalogue, children }: { locale: Locale; catalogue: Catalogue; children: React.ReactNode }) {
  const t = useMemo(() => translator(catalogue, locale), [catalogue, locale]);
  return <I18nContext.Provider value={t}>{children}</I18nContext.Provider>;
}

/** The translator for the active locale. */
export function useT(): Translator {
  const t = useContext(I18nContext);
  if (!t) throw new Error("useT() needs an <I18nProvider> above it");
  return t;
}
