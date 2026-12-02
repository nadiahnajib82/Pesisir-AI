"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV = [
  { href: "/", label: "Home" },
  { href: "/vulnerability", label: "Vulnerability" },
  { href: "/suitability", label: "Development suitability" },
  { href: "/results", label: "Results" },
  { href: "/report", label: "Report" },
  { href: "/data", label: "Data & methods" },
];

export function Logo({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 34 34" aria-hidden="true">
      <rect width="34" height="34" rx="9" fill="#0F7C7E" />
      <path d="M5 20c4-4 8-4 12 0s8 4 12 0M5 26c4-4 8-4 12 0s8 4 12 0" stroke="#fff" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      <circle cx="22" cy="11" r="4" fill="#9FE3E0" />
    </svg>
  );
}

export function Header() {
  const pathname = usePathname();
  const active = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
  return (
    <header className="no-print flex flex-wrap items-center gap-x-7 gap-y-3 bg-navy px-4 py-3 text-white sm:px-7">
      <Link href="/" className="flex items-center gap-2.5 text-white no-underline">
        <Logo />
        <span className="flex flex-col">
          <strong className="font-display text-xl leading-tight">PesisirAI</strong>
          <span className="text-xs text-[#A9C7DB]">Plan Smart. Protect Better.</span>
        </span>
      </Link>
      <nav aria-label="Main" className="flex flex-1 flex-wrap gap-1">
        {NAV.map((n) => (
          <Link
            key={n.href}
            href={n.href}
            aria-current={active(n.href) ? "page" : undefined}
            className={`rounded-lg px-3 py-2.5 text-sm font-medium no-underline ${active(n.href) ? "bg-navy-2 text-white" : "text-[#D6E6F2] hover:bg-[#134C72] hover:text-white"}`}
          >
            {n.label}
          </Link>
        ))}
      </nav>
      <div role="group" aria-label="Language" className="flex overflow-hidden rounded-lg border border-[#5B86A6]">
        <button type="button" aria-pressed="true" className="min-h-9 bg-white px-3.5 text-[13px] font-semibold text-navy">EN</button>
        <button type="button" disabled title="Bahasa Melayu coming soon" className="min-h-9 px-3.5 text-[13px] font-semibold text-[#D6E6F2] opacity-60">BM</button>
      </div>
    </header>
  );
}

export function DemoBanner() {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-[#F1D29B] bg-[#FFF4E0] px-4 py-2 text-[13px] text-[#6E3D00] sm:px-7">
      <b className="rounded bg-[#6E3D00] px-2 py-0.5 text-[11px] tracking-wider text-white">DEMO</b>
      <span>Illustrative data and draft rules. Not an official assessment. Preliminary decision support only: does not grant planning approval.</span>
    </div>
  );
}
