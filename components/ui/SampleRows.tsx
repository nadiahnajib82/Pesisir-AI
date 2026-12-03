// Marks demo rows that are still hard-coded English (replaced by engine output in T-17 part 3).
// `lang="en"` lets screen readers pronounce them as English on the Bahasa Melayu pages.

import { Notice } from "./Notice";

export function SampleRowsNote({ locale, text }: { locale: string; text: string }) {
  return locale === "en" ? null : <Notice className="no-print">{text}</Notice>;
}
