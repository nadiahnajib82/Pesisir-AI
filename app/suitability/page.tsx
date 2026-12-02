import type { Metadata } from "next";
import Link from "next/link";
import { CheckIcon, MockMap, Notice } from "@/components/mock";

export const metadata: Metadata = { title: "Development site setup · PesisirAI mockup" };

const TYPES = ["Residential", "Commercial", "Industrial", "Tourism", "Infrastructure", "Aquaculture", "Reclamation"];
const ACTIVITIES: [string, boolean][] = [
  ["Building within 100 m of shoreline", true],
  ["Coastal engineering works (revetment, jetty)", true],
  ["Land reclamation", false],
  ["Dredging", false],
  ["Drainage outfall to sea", true],
  ["Mangrove clearing", false],
];

export default function SuitabilityPage() {
  return (
    <main className="flex flex-1 flex-wrap items-stretch">
      <section aria-label="Map with drawing tools" className="relative min-h-[560px] flex-[999_1_560px] overflow-hidden bg-[#CFE6F2]">
        <MockMap variant="site" label="Illustrative map with a drawn site of 4.62 hectares near the shoreline, setback zone and erosion segment" />
        <div role="toolbar" aria-label="Drawing tools" className="absolute left-1/2 top-4 flex -translate-x-1/2 flex-wrap gap-1 rounded-xl border border-line bg-white p-1 shadow-[0_4px_14px_rgba(11,59,92,.12)]">
          <button type="button" className="btn btn-primary">Draw site</button>
          <button type="button" className="btn btn-secondary">Edit</button>
          <button type="button" className="btn btn-secondary">Clear</button>
          <button type="button" className="btn btn-secondary">Upload boundary</button>
        </div>
        <div className="card absolute bottom-4 left-4 flex items-center gap-2.5 border-[#BFE3C9] bg-[#F2FAF4] px-4 py-3 text-[13px] text-[#1E6B3A]">
          <CheckIcon /> <span><strong>Valid polygon</strong> · 5 vertices · inside pilot coverage</span>
        </div>
      </section>

      <aside className="flex max-w-[520px] flex-[1_1_420px] flex-col gap-5 border-l border-line bg-white p-6">
        <div className="flex flex-col gap-1.5">
          <span className="lbl">Development suitability · Step 2 of 3</span>
          <h1 className="m-0 font-display text-[26px] font-semibold text-navy">Describe the proposed development</h1>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="card bg-panel p-3.5"><div className="lbl">Site area</div><div className="font-display text-2xl font-bold text-navy">4.62 ha</div><div className="text-xs text-muted">46,200 m² · from polygon</div></div>
          <div className="card bg-panel p-3.5"><div className="lbl">Location</div><div className="text-sm font-semibold">[Pilot district]</div><div className="text-xs text-muted">UPZP [ID]</div></div>
        </div>

        <fieldset className="m-0 flex flex-col gap-2.5 border-0 p-0">
          <legend className="lbl mb-2.5 p-0">Development type</legend>
          <div className="flex flex-wrap gap-2">
            {TYPES.map((t) => (
              <label key={t} className="relative inline-flex">
                <input type="radio" name="devtype" defaultChecked={t === "Tourism"} className="peer absolute inset-0 m-0 opacity-0" />
                <span className="inline-flex min-h-10 items-center rounded-full border border-[#B9CCD8] bg-white px-3.5 text-[13px] font-medium peer-checked:border-navy peer-checked:bg-navy peer-checked:text-white peer-focus-visible:outline-3 peer-focus-visible:outline-[#7CC4E8]">{t}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="m-0 flex flex-col gap-0.5 border-0 p-0">
          <legend className="lbl mb-2 p-0">Development activities</legend>
          {ACTIVITIES.map(([a, on]) => (
            <label key={a} className="flex min-h-9 items-center gap-2.5 text-sm">
              <input type="checkbox" defaultChecked={on} className="h-4.5 w-4.5 accent-teal" />
              {a}
            </label>
          ))}
        </fieldset>

        <label className="field">Additional information (optional)<textarea placeholder="e.g. number of units, building height, phasing" /></label>

        <Notice>Vulnerability results for UPZP [ID] will be reused automatically. You do not need to run Module 1 again.</Notice>

        <div className="mt-auto flex flex-wrap gap-2.5">
          <Link className="btn btn-primary flex-1" href="/results">Run assessment</Link>
          <Link className="btn btn-secondary" href="/">Back</Link>
        </div>
      </aside>
    </main>
  );
}
