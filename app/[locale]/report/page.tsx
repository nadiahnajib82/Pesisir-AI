import { notFound } from "next/navigation";

import { PrintButton } from "@/components/report/PrintButton";
import { ButtonLink, DemoBanner, Notice } from "@/components/ui";
import { getTranslator } from "@/lib/i18n/catalogues";
import { localePath } from "@/lib/i18n/locales";
import { pageMetadata } from "@/lib/i18n/metadata";
import { localeParam } from "@/lib/i18n/page";

export const generateMetadata = pageMetadata("ui.report.page_title");

// The A4 sheets are the static mockup until T-17 part 3 (report from the AssessmentResult,
// in the chosen language). They are marked lang="en" so screen readers read them as English.

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="avoid-break flex flex-col gap-1.5">
      <h2 className="m-0 border-b-[1.5px] border-teal pb-0.5 font-display text-[12.5px] font-bold text-navy">{title}</h2>
      {children}
    </section>
  );
}

function Table({ head, rows, numCols = [] }: { head: string[]; rows: (string | number)[][]; numCols?: number[] }) {
  return (
    <table className="w-full border-collapse text-[10px]">
      <thead><tr>{head.map((h, i) => <th key={h} className={`bg-[#EEF4F8] px-1.5 py-1 font-semibold text-body ${numCols.includes(i) ? "text-right" : "text-left"}`}>{h}</th>)}</tr></thead>
      <tbody>
        {rows.map((r) => (
          <tr key={String(r[0])}>{r.map((c, i) => <td key={i} className={`border-b border-[#E4EBF0] px-1.5 py-1 align-top ${numCols.includes(i) ? "text-right" : ""}`}>{c}</td>)}</tr>
        ))}
      </tbody>
    </table>
  );
}

const Banner = () => <DemoBanner compact badge="DEMO" text="Illustrative data and draft rules. Not an official site assessment." />;

const sheet = "print-sheet flex w-full max-w-[640px] flex-col gap-3.5 bg-white p-10 text-[11px] leading-[1.45] shadow-[0_6px_24px_rgba(11,59,92,.18)]";

export default async function ReportPage({ params }: PageProps<"/[locale]/report">) {
  const locale = await localeParam(params);
  if (!locale) notFound();
  const t = getTranslator(locale);
  return (
    <div className="flex flex-1 flex-col bg-[#E4EAEE]">
      <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-line bg-white px-4 py-3.5 sm:px-7">
        <div className="flex flex-col gap-0.5"><strong className="text-base text-navy">{t("ui.report.preview")}</strong><span className="text-[13px] text-muted">{t("ui.report.preview_note")}</span></div>
        <div className="flex flex-wrap gap-2.5"><ButtonLink href={localePath(locale, "/results")}>{t("ui.common.back_to_results")}</ButtonLink><PrintButton /></div>
      </div>
      {locale !== "en" && <div className="no-print px-4 pt-4 sm:px-7"><Notice>{t("ui.report.language_note")}</Notice></div>}

      <main className="flex flex-1 flex-wrap items-start justify-center gap-8 px-4 pb-12 pt-8 print:block print:p-0">
        <article lang="en" className={sheet} aria-label="Report page 1">
          <div className="flex items-start justify-between gap-4">
            <div className="flex flex-col gap-0.5"><strong className="font-display text-lg text-navy">Coastal Development Assessment</strong><span className="text-muted">PesisirAI preliminary decision support · 2 Dec 2026 · Ref [assessment ID]</span></div>
            <strong className="font-display text-[13px] text-teal">PesisirAI</strong>
          </div>
          <Banner />
          <Section title="1. Site">
            <div className="grid grid-cols-2 gap-x-4 gap-y-0.5">
              <div><span className="text-muted">Location:</span> [Pilot district], [Pilot state]</div>
              <div><span className="text-muted">Coordinates:</span> 0.0000, 0.0000</div>
              <div><span className="text-muted">Area:</span> 4.62 ha (46,200 m²)</div>
              <div><span className="text-muted">Development:</span> Tourism</div>
              <div><span className="text-muted">Activities:</span> shoreline building, coastal works, outfall</div>
              <div><span className="text-muted">Spatial unit:</span> UPZP [ID]</div>
            </div>
          </Section>
          <Section title="2. Location map and constraints">
            <svg viewBox="0 0 520 170" role="img" aria-label="Illustrative site location map with setback zone and erosion" className="h-auto w-full border border-line">
              <rect width="520" height="170" fill="#CFE6F2" />
              <path d="M0 0H520V50C460 60 420 45 370 70C320 95 290 85 250 110C210 135 180 128 130 150C90 165 40 160 0 170Z" fill="#EEF3EA" />
              <path d="M520 50C460 60 420 45 370 70C320 95 290 85 250 110C210 135 180 128 130 150C90 165 40 160 0 170" fill="none" stroke="#C2410C" strokeOpacity=".18" strokeWidth="22" />
              <path d="M250 110C280 92 300 85 320 82" fill="none" stroke="#C2410C" strokeWidth="5" strokeLinecap="round" />
              <path d="M232 60L300 50L310 86L265 96L240 92Z" fill="#0F7C7E" fillOpacity=".3" stroke="#0F7C7E" strokeWidth="2.5" />
              <text x="330" y="40" fontSize="10" fill="#0B3B5C">Site · setback zone · erosion</text>
            </svg>
          </Section>
          <Section title="3. Coastal vulnerability">
            <div className="grid grid-cols-2 gap-x-4 gap-y-0.5">
              <div><span className="text-muted">Index:</span> 2.84 (published NCVI)</div>
              <div><span className="text-muted">Class:</span> unclassified (draft method)</div>
              <div><span className="text-muted">CVIp / CVIb / CVIs:</span> 3.10 / 2.60 / not available</div>
              <div><span className="text-muted">Scale:</span> UPZP, not lot level</div>
            </div>
            <div><span className="text-muted">Factors:</span> active erosion on two segments; soft alluvial geology.</div>
          </Section>
          <Section title="4. Development Suitability Index">
            <div className="flex items-baseline gap-5"><strong className="font-display text-xl text-navy">56.7%</strong><span>preliminary · coverage 78.9% · no validated class mapping</span></div>
            <Table
              head={["Criterion", "Outcome", "W", "R", "W×R"]}
              numCols={[2, 3, 4]}
              rows={[
                ["Coastal vulnerability", "Conditional", 20, "0.5", "10.0"],
                ["Coastal setback", "Does not meet", 15, "0.0", "0.0"],
                ["Land-use compatibility", "Meets", 15, "1.0", "15.0"],
                ["Environmental sensitivity", "Conditional", 10, "0.5", "5.0"],
                ["Biodiversity", "Meets", 10, "1.0", "10.0"],
                ["Development activities", "Conditional", 5, "0.5", "2.5"],
              ]}
            />
          </Section>
          <div className="mt-auto flex justify-between text-[9px] text-muted"><span>Weights: DSI criteria draft v0.1 (illustrative)</span><span>Page 1 of 2</span></div>
        </article>

        <article lang="en" className={`${sheet} print:break-before-page`} aria-label="Report page 2">
          <Banner />
          <Section title="5. Coverage and missing information">
            <div>6 assessed · 2 insufficient information · 1 not applicable. Missing: hazard exposure layer, geology layer, socio-economic inputs, sea-level rise layer. These are unscored, not passed.</div>
          </Section>
          <Section title="6. Compliance findings">
            <div><strong>No verified prohibition applies.</strong> Triggered: R-01 coastal setback, R-04 coastal engineering works, R-06 drainage outfall, R-07 mangrove nearby, R-08 planning application (all draft). Unresolved: R-02 prescribed activity screening, R-09 erosion exposure, R-10 geological instability.</div>
          </Section>
          <Section title="7. Issue · action · agency">
            <Table
              head={["Issue", "Action", "Referral"]}
              rows={[
                ["Setback conflict", "Review layout and footprint", "PBT / JPS"],
                ["Erosion exposure", "Site-specific technical assessment", "JPS"],
                ["Sensitive ecosystem nearby", "Review impacts and alternatives", "Environmental agency"],
                ["Missing information", "Obtain hazard and geology evidence", "JMG / data custodian"],
              ]}
            />
          </Section>
          <Section title="8. Technical studies and submission checklist">
            <Table
              head={["Item", "Status", "Agency"]}
              rows={[
                ["Coastal engineering / hydraulic study", "Conditional", "JPS"],
                ["Drainage and stormwater assessment", "Conditional", "JPS / PBT"],
                ["Ecological assessment", "Conditional", "Environmental agency"],
                ["Development Proposal Report (LCP)", "Conditional", "PBT / PLANMalaysia"],
                ["Coastal erosion assessment", "To confirm", "JPS"],
                ["EIA screening", "To confirm", "JAS"],
                ["Geological / geotechnical assessment", "To confirm", "JMG"],
              ]}
            />
          </Section>
          <Section title="9. Sources and versions">
            <div>CVI methodology draft v0.1 (RFZPPN-2 reference) · DSI criteria draft v0.1 · Rules draft v0.1 · Datasets: UPZP boundaries [version], erosion [version], land use [version]. Assessed 2 Dec 2026.</div>
          </Section>
          <Section title="10. Statement">
            <div>This report gives preliminary decision support only. It does not grant planning approval and is not an official PLANMalaysia compliance assessment. Demonstration data is used where marked.</div>
          </Section>
          <div className="mt-auto flex justify-end text-[9px] text-muted"><span>Page 2 of 2</span></div>
        </article>
      </main>
    </div>
  );
}
