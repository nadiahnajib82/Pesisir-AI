import type { Metadata } from "next";

export const metadata: Metadata = { title: "Data & methodology · PesisirAI mockup" };

const DATASETS: [string, string, string, string, string, string, string, boolean][] = [
  ["UPZP boundaries and published NCVI", "PLANMalaysia", "GeoJSON / CSV", "[TBC]", "[Pilot area]", "EPSG:4326", "[TBC]", true],
  ["CVI parameters", "PLANMalaysia, technical agencies", "JSON / CSV", "[TBC]", "[Pilot area]", "n/a", "[TBC]", true],
  ["Erosion and coastal management zones", "JPS / PLANMalaysia", "GeoJSON", "[TBC]", "[Pilot area]", "EPSG:4326", "[TBC]", true],
  ["Geology", "JMG", "GeoJSON", "—", "—", "—", "—", false],
  ["Sea-level rise", "NAHRIM / relevant agencies", "JSON / GeoJSON", "—", "—", "—", "—", false],
  ["Land use and zoning", "PLANMalaysia / PBT", "GeoJSON", "[TBC]", "[Pilot area]", "EPSG:4326", "[TBC]", true],
  ["Sensitive areas and ecosystems", "Relevant custodians", "GeoJSON", "[TBC]", "[Pilot area]", "EPSG:4326", "[TBC]", true],
  ["Administrative boundaries", "Authorised providers", "GeoJSON", "[TBC]", "[Pilot area]", "EPSG:4326", "[TBC]", true],
];

const OPEN = [
  "Official CVI/NCVI equations, parameter scores and 5-class boundaries",
  "DSI criteria, weights, numeric bands and minimum coverage policy",
  "Pilot geography and authorised datasets with their limitations",
  "Jurisdictional rules, statutory restrictions and local OSC checklists",
  "Reference scenarios and technical reviewers",
];

export default function DataPage() {
  return (
    <main className="mx-auto box-border flex w-full max-w-[1320px] flex-1 flex-col gap-5.5 px-4 pb-12 pt-7 sm:px-7">
      <div className="flex max-w-[860px] flex-col gap-1.5">
        <h1 className="m-0 font-display text-[28px] font-semibold text-navy">Data &amp; methodology</h1>
        <p className="m-0 text-sm leading-relaxed text-body">Every result in PesisirAI traces back to the datasets, methods and rules listed here. Nothing is estimated when data is missing.</p>
      </div>

      <section className="grid grid-cols-[repeat(auto-fit,minmax(260px,1fr))] gap-4">
        {[
          ["CVI / NCVI methodology", "RFZPPN-2 reference · v0.1", "Draft · formulas and classes to verify"],
          ["DSI configuration", "WMCA criteria · v0.1", "Draft · weights and bands not agreed"],
          ["Planning rules", "Rule set · v0.1 · 10 rules", "Draft · 0 verified"],
        ].map(([lbl, title, status]) => (
          <div key={lbl} className="card flex flex-col gap-2"><span className="lbl">{lbl}</span><strong className="text-base">{title}</strong><span className="pill pill-draft self-start">{status}</span></div>
        ))}
      </section>

      <section className="card overflow-hidden p-0">
        <div className="p-4"><h2 className="m-0 font-display text-lg font-semibold">Datasets</h2></div>
        <div className="overflow-x-auto">
          <table className="data-table min-w-[980px]">
            <thead><tr><th>Dataset</th><th>Custodian</th><th>Format</th><th>Version / date</th><th>Coverage</th><th>CRS</th><th>Licence</th><th>Status</th></tr></thead>
            <tbody>
              {DATASETS.map(([name, cust, fmt, ver, cov, crs, lic, loaded]) => (
                <tr key={name}>
                  <td><strong>{name}</strong></td><td>{cust}</td><td>{fmt}</td><td>{ver}</td><td>{cov}</td><td>{crs}</td><td>{lic}</td>
                  <td>{loaded ? <span className="pill pill-draft">Demo</span> : <span className="pill pill-unk">Not loaded</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="flex flex-wrap gap-5">
        <section className="card flex min-w-0 flex-[999_1_560px] flex-col">
          <h2 className="mb-2 mt-0 font-display text-lg font-semibold">Open validation items</h2>
          {OPEN.map((o) => (
            <div key={o} className="flex items-start gap-2.5 border-t border-hair py-2.5 text-sm leading-snug"><span className="pill pill-unk">Open</span><span>{o}</span></div>
          ))}
        </section>
        <section className="card flex flex-[1_1_360px] flex-col gap-2.5">
          <h2 className="m-0 font-display text-lg font-semibold">References</h2>
          <a className="text-sm" href="https://myplan.planmalaysia.gov.my/portal-main/publication-details?id=8">RFZPPN-2 Volume 1</a>
          <a className="text-sm" href="https://myplan.planmalaysia.gov.my/portal-main/publication-details?id=9">RFZPPN-2 Volume 2</a>
          <a className="text-sm" href="https://www.water.gov.my/index.php/pages/view/693">JPS coastal engineering guidance</a>
          <p className="mb-0 mt-1.5 text-[13px] leading-normal text-muted">PesisirAI complements the Malaysia Urban Observatory (MUO). Full integration is planned for a later phase.</p>
        </section>
      </div>
    </main>
  );
}
