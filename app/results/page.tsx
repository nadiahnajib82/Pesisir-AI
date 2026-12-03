import type { Metadata } from "next";
import Link from "next/link";
import { CheckIcon } from "@/components/mock";
import { ExplanationToggle } from "@/components/ExplanationToggle";

export const metadata: Metadata = { title: "Results summary · PesisirAI mockup" };

const ISSUES = [
  { pill: "pill-no", label: "Does not meet", text: "Part of the site lies inside the draft coastal setback zone.", href: "/results/compliance", agency: "PBT / JPS" },
  { pill: "pill-cond", label: "Conditional", text: "Erosion exposure on the adjacent shoreline segment. Site-specific assessment advised.", href: "/results/compliance", agency: "JPS" },
  { pill: "pill-cond", label: "Conditional", text: "Coastal engineering works proposed. Hydraulic study may be required.", href: "/results/checklist", agency: "JPS" },
  { pill: "pill-unk", label: "Unknown", text: "Geology and hazard layers are not loaded. These criteria are unscored, not passed.", href: "/data", agency: "JMG" },
];

export default function ResultsSummaryPage() {
  return (
    <>
      <section aria-label="Key results" className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-4">
        <div className="card flex flex-col gap-2">
          <span className="lbl">Coastal vulnerability</span>
          <span className="font-display text-4xl font-bold text-navy">2.84</span>
          <span className="pill pill-cond self-start">Unclassified · draft method</span>
          <span className="text-xs text-muted">Published NCVI · UPZP scale, not lot level</span>
        </div>
        <div className="card flex flex-col gap-2">
          <span className="lbl">Development Suitability Index</span>
          <span className="font-display text-4xl font-bold text-navy">56.7%</span>
          <span className="pill pill-unk self-start">Preliminary · partial coverage</span>
          <span className="text-xs text-muted">No validated class mapping yet</span>
        </div>
        <div className="card flex flex-col gap-2">
          <span className="lbl">Assessment coverage</span>
          <span className="font-display text-4xl font-bold text-navy">78.9%</span>
          <div className="h-2.5 overflow-hidden rounded bg-[#ECEDF7]"><div className="h-full w-[78.9%] bg-teal" /></div>
          <span className="text-xs text-muted">6 assessed · 2 insufficient information · 1 not applicable</span>
        </div>
        <div className="card flex flex-col gap-2">
          <span className="lbl">Prohibition status</span>
          <span className="flex items-center gap-2 text-lg font-bold text-[#1E6B3A]"><CheckIcon size={22} />None verified</span>
          <span className="pill pill-unk self-start">3 rules unresolved</span>
          <span className="text-xs text-muted">Draft rules cannot assert a prohibition</span>
        </div>
      </section>

      <div className="flex flex-wrap gap-5">
        <section className="card flex min-w-0 flex-[999_1_560px] flex-col gap-1">
          <div className="mb-2 flex flex-col gap-1.5 rounded-[10px] border border-line bg-panel px-4 py-3.5">
            <span className="lbl">Overall screening outcome</span>
            <strong className="text-[17px] text-navy">Preliminary result · no class assigned</strong>
            <span className="text-[13px] leading-normal text-body">DSI classification bands are not yet validated, so the numeric DSI and rule findings are shown without a suitability label.</span>
          </div>
          <h2 className="mb-1 mt-2 font-display text-lg font-semibold">Key issues</h2>
          {ISSUES.map((i, n) => (
            <div key={i.text} className={`flex items-start gap-3 py-3 text-sm leading-snug ${n < ISSUES.length - 1 ? "border-b border-hair" : ""}`}>
              <span className={`pill ${i.pill}`}>{i.label}</span>
              <span className="flex-1">{i.text}</span>
              <Link href={i.href} className="text-[13px] font-semibold">{i.agency}</Link>
            </div>
          ))}
        </section>
        <ExplanationToggle />
      </div>
    </>
  );
}
