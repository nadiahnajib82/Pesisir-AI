"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/results", label: "Summary" },
  { href: "/results/scorecard", label: "DSI scorecard" },
  { href: "/results/compliance", label: "Compliance & actions" },
  { href: "/results/checklist", label: "Submission checklist" },
];

export function ResultTabs() {
  const pathname = usePathname();
  return (
    <nav aria-label="Result sections" className="flex flex-wrap gap-1 border-b border-line">
      {TABS.map((t) => {
        const on = pathname === t.href;
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={on ? "page" : undefined}
            className={`-mb-px border-b-[3px] px-4 py-3 text-sm font-semibold no-underline ${on ? "border-teal text-navy" : "border-transparent text-muted hover:text-navy"}`}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
