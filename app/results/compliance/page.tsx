import type { Metadata } from "next";
import { CheckIcon } from "@/components/mock";

export const metadata: Metadata = { title: "Compliance & actions · PesisirAI mockup" };

type Rule = [title: string, desc: string, type: string, sevCls: string, sev: string, resCls: string, res: string, source: string, authority: string];
const RULES: Rule[] = [
  ["R-01 Coastal setback", "Site footprint within setback distance", "Statutory requirement", "pill-cond", "Conditional", "pill-no", "Triggered", "[Source TBC] · [section]", "PBT / JPS"],
  ["R-02 Prescribed activity screening", "Coastal works may be a prescribed activity", "Statutory requirement", "pill-cond", "Conditional", "pill-unk", "? Unresolved", "[Source TBC] · [section]", "JAS"],
  ["R-03 Protected mangrove area", "Development inside protected mangrove", "Statutory requirement", "pill-no", "Prohibited", "pill-ok", "Not triggered", "[Source TBC] · [section]", "Relevant authority"],
  ["R-04 Coastal engineering works", "Revetment or jetty proposed", "Technical guideline", "pill-info", "Advisory", "pill-no", "Triggered", "JPS coastal engineering guidance", "JPS"],
  ["R-05 Reclamation approval", "Land reclamation proposed", "Statutory requirement", "pill-cond", "Conditional", "pill-ok", "Not triggered", "[Source TBC] · [section]", "Relevant technical agencies"],
  ["R-06 Drainage outfall to sea", "Drainage outfall to sea proposed", "Technical guideline", "pill-cond", "Conditional", "pill-no", "Triggered", "[Source TBC] · [section]", "JPS / PBT"],
  ["R-07 Mangrove nearby", "Mangrove within 500 m of the site", "Technical guideline", "pill-cond", "Conditional", "pill-no", "Triggered", "[Source TBC] · [section]", "Environmental agency"],
  ["R-08 Planning application", "Development Proposal Report, where applicable", "Statutory requirement", "pill-cond", "Conditional", "pill-no", "Triggered", "Act 172 · [section TBC]", "PBT / PLANMalaysia"],
  ["R-09 Erosion exposure", "Erosion on an adjacent shoreline segment (class not yet assigned)", "Technical guideline", "pill-cond", "Conditional", "pill-unk", "? Unresolved", "[Source TBC] · [section]", "JPS"],
  ["R-10 Geological instability", "Soft or unstable ground (geology layer not loaded)", "Technical guideline", "pill-cond", "Conditional", "pill-unk", "? Unresolved", "[Source TBC] · [section]", "JMG"],
];

const MATRIX = [
  ["Setback conflict", "DSI · Coastal setback · R-01", "Review layout and development footprint", "PBT / JPS"],
  ["Erosion exposure", "DSI · Coastal vulnerability", "Obtain site-specific technical assessment", "JPS"],
  ["Sensitive ecosystem nearby", "DSI · Environmental sensitivity", "Review impacts and alternatives", "Relevant environmental agency"],
  ["Coastal engineering works", "R-04", "Prepare coastal engineering / hydraulic study", "JPS"],
  ["Missing information", "DSI · Hazard, Geology · R-02", "Obtain hazard, geology and activity evidence", "JMG / JAS / data custodian"],
];

export default function CompliancePage() {
  return (
    <>
      <div className="flex flex-wrap gap-5">
        <section className="card flex flex-[1_1_380px] flex-col gap-2.5 border-[#BFE3C9] bg-[#F2FAF4]">
          <span className="lbl">Prohibition status · this site</span>
          <span className="flex items-center gap-2.5 text-xl font-bold text-[#1E6B3A]"><CheckIcon size={26} />No verified prohibition applies</span>
          <span className="text-[13px] leading-normal text-body">1 draft prohibition rule was checked and not triggered. 3 rules are unresolved because their input data is missing.</span>
        </section>
        <section className="card flex flex-[1_1_520px] flex-col gap-3 border-2 border-dashed border-[#A1261B]">
          <span className="lbl text-[#A1261B]">State example · how a verified prohibition is shown</span>
          <div className="flex items-start gap-3 rounded-[10px] bg-[#A1261B] px-4 py-3.5 text-white">
            <svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true" className="flex-none"><path d="M8 3h8l5 5v8l-5 5H8l-5-5V8z" stroke="#fff" strokeWidth="2" fill="none" strokeLinejoin="round" /><path d="M9 9l6 6M15 9l-6 6" stroke="#fff" strokeWidth="2" strokeLinecap="round" /></svg>
            <div className="flex flex-col gap-1"><strong className="text-base">Prohibited under applicable criteria</strong><span className="text-[13px] leading-snug">[Verified rule title] · [Source document, section] · Authority: [approving authority]</span></div>
          </div>
          <span className="text-[13px] text-body">The DSI stays visible beside it: <strong>DSI 82.0% (preliminary)</strong>. A high DSI never cancels a verified prohibition.</span>
        </section>
      </div>

      <section className="card overflow-hidden p-0">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 p-4">
          <h2 className="m-0 font-display text-lg font-semibold">Statutory compliance screening</h2>
          <span className="flex flex-wrap gap-1.5"><span className="pill pill-draft">Draft rule</span><span className="pill pill-info">Verified rule</span></span>
        </div>
        <div className="overflow-x-auto">
          <table className="data-table min-w-[900px]">
            <thead><tr><th>Rule</th><th>Type</th><th>Severity</th><th>Result</th><th>Verification</th><th>Source</th><th>Authority</th></tr></thead>
            <tbody>
              {RULES.map(([title, desc, type, sevCls, sev, resCls, res, source, authority]) => (
                <tr key={title}>
                  <td><strong>{title}</strong><div className="text-xs text-muted">{desc}</div></td>
                  <td>{type}</td>
                  <td><span className={`pill ${sevCls}`}>{sev}</span></td>
                  <td><span className={`pill ${resCls}`}>{res}</span></td>
                  <td><span className="pill pill-draft">Draft</span></td>
                  <td className="text-xs text-muted">{source}</td>
                  <td>{authority}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card overflow-hidden p-0">
        <div className="flex flex-col gap-1 p-4">
          <h2 className="m-0 font-display text-lg font-semibold">Issue → action → agency</h2>
          <span className="text-[13px] text-muted">Indicative pathways. Operational recommendations follow verified, applicable rules.</span>
        </div>
        <div className="overflow-x-auto">
          <table className="data-table min-w-[900px]">
            <thead><tr><th>Issue</th><th>Raised by</th><th>Potential action</th><th>Indicative referral</th></tr></thead>
            <tbody>
              {MATRIX.map(([issue, by, action, ref]) => (
                <tr key={issue}><td><strong>{issue}</strong></td><td>{by}</td><td>{action}</td><td>{ref}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
