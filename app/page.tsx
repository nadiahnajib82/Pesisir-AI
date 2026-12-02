import Link from "next/link";
import { MockMap, Notice } from "@/components/mock";

const LAYERS: [string, boolean, boolean?][] = [
  ["Pilot coverage", true],
  ["UPZP planning units", true],
  ["Erosion (JPS)", false],
  ["Sensitive ecosystems", false],
  ["Land use & zoning", false],
  ["Sea-level rise · not available", false, true],
];

export default function HomePage() {
  return (
    <main className="flex flex-1 flex-wrap items-stretch">
      <aside className="flex max-w-[460px] flex-[1_1_380px] flex-col gap-5 border-r border-line bg-white p-7">
        <div className="flex flex-col gap-1.5">
          <h1 className="m-0 font-display text-[28px] font-semibold text-navy">Start a coastal assessment</h1>
          <p className="m-0 text-sm leading-normal text-muted">Choose a location, then pick what you want to assess. Results show their sources, coverage and limitations.</p>
        </div>

        <section className="flex flex-col gap-3.5" aria-labelledby="step1">
          <h2 id="step1" className="lbl m-0">Step 1 · Location</h2>
          <div className="grid grid-cols-2 gap-3">
            <label className="field">State<select><option>[Pilot state]</option></select></label>
            <label className="field">District<select><option>[Pilot district]</option></select></label>
          </div>
          <label className="field">Search place or lot<input type="search" placeholder="e.g. town, road, lot number" /></label>
          <div className="grid grid-cols-2 gap-3">
            <label className="field">Latitude<input placeholder="0.0000" /></label>
            <label className="field">Longitude<input placeholder="0.0000" /></label>
          </div>
          <p className="m-0 text-[13px] text-muted">Or click a point on the map.</p>
        </section>

        <section className="flex flex-col gap-3" aria-labelledby="step2">
          <h2 id="step2" className="lbl m-0">Step 2 · Assessment</h2>
          <Link href="/vulnerability" className="flex flex-col gap-1 rounded-xl border border-line bg-white p-4 text-ink no-underline hover:border-teal hover:bg-[#F0FAFA]">
            <strong className="text-[15px]">Coastal vulnerability</strong>
            <span className="text-[13px] leading-snug text-muted">Physical, biodiversity and socio-economic vulnerability for the coastal planning unit (UPZP).</span>
          </Link>
          <Link href="/suitability" className="flex flex-col gap-1 rounded-xl border border-line bg-white p-4 text-ink no-underline hover:border-teal hover:bg-[#F0FAFA]">
            <strong className="text-[15px]">Development suitability</strong>
            <span className="text-[13px] leading-snug text-muted">Draw a site, choose a development type and get the DSI, compliance screening and submission checklist.</span>
          </Link>
        </section>

        <Notice><strong>Pilot coverage:</strong> [pilot area to be confirmed]. Locations outside the outlined area show a coverage limitation instead of results.</Notice>
      </aside>

      <section aria-label="Map" className="relative min-h-[560px] flex-[999_1_560px] overflow-hidden bg-[#CFE6F2]">
        <MockMap variant="home" label="Illustrative coastal map showing land, sea, pilot coverage outline and planning units" />
        <div className="card absolute left-5 top-5 flex w-[240px] flex-col gap-1.5 px-4 py-3.5">
          <div className="lbl">Layers</div>
          {LAYERS.map(([name, on, disabled]) => (
            <label key={name} className={`flex min-h-8 items-center gap-2.5 text-[13px] ${disabled ? "text-[#6B7A86]" : ""}`}>
              <input type="checkbox" defaultChecked={on} disabled={disabled} />
              {name}
            </label>
          ))}
        </div>
        <div className="card absolute bottom-5 left-5 flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 text-xs">
          <span>Pilot coverage (dashed teal)</span>
          <span>UPZP unit (dashed blue)</span>
          <span>Selected point (dark dot)</span>
          <span className="text-muted">Basemap: illustration</span>
        </div>
      </section>
    </main>
  );
}
