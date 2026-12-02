import type { Metadata } from "next";

export const metadata: Metadata = { title: "DSI scorecard · PesisirAI mockup" };

type Row = [name: string, cat: string, applies: string, evidence: string, pill: string, outcome: string, w: number, r: string, c: string, agency: string, action: string];

const ROWS: Row[] = [
  ["Coastal vulnerability", "PesisirAI proposed", "Yes", "Published NCVI 2.84 for UPZP [ID]", "pill-cond", "◐ Conditional", 20, "0.5", "10.0", "JPS", "Site-specific coastal review"],
  ["Coastal setback", "Statutory · draft rule", "Yes", "0.4 ha of site inside setback zone", "pill-no", "✕ Does not meet", 15, "0.0", "0.0", "PBT / JPS", "Revise layout and footprint"],
  ["Land-use compatibility", "Adopted planning policy", "Yes", "Zoning layer: tourism permitted (demo)", "pill-ok", "✓ Meets", 15, "1.0", "15.0", "PBT / PLANMalaysia", "None"],
  ["Environmental sensitivity", "Technical guideline", "Yes", "Mangrove stand 180 m from boundary", "pill-cond", "◐ Conditional", 10, "0.5", "5.0", "Environmental agency", "Ecological review"],
  ["Hazard exposure", "Technical guideline", "Yes", "Hazard layer not loaded", "pill-unk", "? Insufficient info", 10, "—", "—", "JPS", "Obtain hazard evidence"],
  ["Biodiversity", "PesisirAI proposed", "Yes", "No protected-area overlap", "pill-ok", "✓ Meets", 10, "1.0", "10.0", "Environmental agency", "None"],
  ["Development activities", "Professional recommendation", "Yes", "Coastal works and outfall selected", "pill-cond", "◐ Conditional", 5, "0.5", "2.5", "JPS / JAS", "Confirm activity details"],
  ["Geological stability", "Technical guideline", "Yes", "Geology layer not loaded", "pill-unk", "? Insufficient info", 10, "—", "—", "JMG", "Obtain geology data"],
  ["Aquaculture zone fit", "Adopted planning policy", "No", "Not an aquaculture proposal", "pill-na", "— Not applicable", 5, "—", "—", "—", "—"],
];

const FILTERS = ["All 9", "Does not meet", "Conditional", "Insufficient information", "Not applicable"];

export default function ScorecardPage() {
  return (
    <>
      <section className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-3">
        <div className="card p-4"><div className="lbl">DSI (preliminary)</div><div className="font-display text-3xl font-bold text-navy">56.7%</div><div className="text-xs text-muted">100 × 42.5 ÷ 75</div></div>
        <div className="card p-4"><div className="lbl">Coverage</div><div className="font-display text-3xl font-bold text-navy">78.9%</div><div className="text-xs text-muted">75 assessed ÷ 95 applicable weight</div></div>
        <div className="card p-4"><div className="lbl">Criteria</div><div className="mt-2 flex flex-wrap gap-1.5"><span className="pill pill-ok">6 assessed</span><span className="pill pill-unk">2 insufficient info</span><span className="pill pill-na">1 not applicable</span></div></div>
        <div className="card p-4"><div className="lbl">Configuration</div><div className="mt-1.5 text-sm font-semibold">DSI criteria draft v0.1</div><div className="text-xs font-semibold text-[#A1261B]">Weights illustrative, not agreed</div></div>
      </section>

      <section className="card overflow-hidden p-0">
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3.5">
          <span className="lbl mr-1.5">Show</span>
          {FILTERS.map((f, i) => (
            <button key={f} type="button" aria-pressed={i === 0} className={`min-h-9 rounded-full border px-3.5 text-xs font-semibold ${i === 0 ? "border-navy bg-navy text-white" : "border-[#B9CCD8] bg-white text-body"}`}>{f}</button>
          ))}
        </div>
        <div className="overflow-x-auto">
          <table className="data-table min-w-[1100px]">
            <thead>
              <tr><th>Criterion</th><th>Applies</th><th>Evidence / source</th><th>Outcome</th><th className="num">Weight</th><th className="num">Multiplier</th><th className="num">Contribution</th><th>Reviewing agency</th><th>Recommended action</th></tr>
            </thead>
            <tbody>
              {ROWS.map(([name, cat, applies, ev, pill, outcome, w, r, c, agency, action]) => (
                <tr key={name} className={applies === "No" ? "text-[#4B5862]" : ""}>
                  <td><strong>{name}</strong><div className="text-[11px] font-semibold text-muted">{cat}</div></td>
                  <td>{applies}</td>
                  <td>{ev}</td>
                  <td><span className={`pill ${pill}`}>{outcome}</span></td>
                  <td className="num">{w}</td>
                  <td className="num">{r}</td>
                  <td className="num">{c}</td>
                  <td>{agency}</td>
                  <td>{action}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-panel font-bold"><td colSpan={4}>Assessed applicable criteria</td><td className="num">75</td><td /><td className="num">42.5</td><td colSpan={2}>DSI = 56.7% · coverage 78.9%</td></tr>
            </tfoot>
          </table>
        </div>
      </section>

      <p className="m-0 text-[13px] leading-normal text-muted">Insufficient information is never scored as zero: it stays in the coverage denominator. Not-applicable criteria are left out of both DSI and coverage. A high DSI never cancels a verified prohibition.</p>
    </>
  );
}
