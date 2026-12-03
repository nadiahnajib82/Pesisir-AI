import { notFound } from "next/navigation";

import { Card, PageTitle, SampleRowsNote, SectionTitle, StatusPill } from "@/components/ui";
import { getTranslator } from "@/lib/i18n/catalogues";
import { pageMetadata } from "@/lib/i18n/metadata";
import { localeParam } from "@/lib/i18n/page";

export const generateMetadata = pageMetadata("ui.data.page_title");

// Sample rows until T-15 serves /api/data. Free text stays English (lang="en").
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

export default async function DataPage({ params }: PageProps<"/[locale]/data">) {
  const locale = await localeParam(params);
  if (!locale) notFound();
  const t = getTranslator(locale);
  return (
    <main className="mx-auto box-border flex w-full max-w-[1320px] flex-1 flex-col gap-5.5 px-4 pb-12 pt-7 sm:px-7">
      <div className="flex max-w-[860px] flex-col gap-1.5">
        <PageTitle>{t("ui.data.title")}</PageTitle>
        <p className="m-0 text-sm leading-relaxed text-body">{t("ui.data.intro")}</p>
      </div>

      <section className="grid grid-cols-[repeat(auto-fit,minmax(260px,1fr))] gap-4">
        {(["methodology", "dsi", "rules"] as const).map((k) => (
          <Card key={k} className="flex flex-col gap-2">
            <span className="lbl">{t(`ui.data.${k}`)}</span>
            <strong className="text-base">{t(`ui.data.${k}_version`)}</strong>
            <StatusPill status="draft" className="self-start">{t(`ui.data.${k}_status`)}</StatusPill>
          </Card>
        ))}
      </section>

      <SampleRowsNote locale={locale} text={t("ui.common.sample_rows")} />

      <Card as="section" className="overflow-hidden p-0">
        <div className="p-4"><SectionTitle>{t("ui.data.datasets")}</SectionTitle></div>
        <div className="overflow-x-auto">
          <table className="data-table min-w-[980px]">
            <thead>
              <tr>
                <th>{t("ui.data.col_dataset")}</th><th>{t("ui.data.col_custodian")}</th><th>{t("ui.data.col_format")}</th><th>{t("ui.data.col_version")}</th>
                <th>{t("ui.data.col_coverage")}</th><th>{t("ui.data.col_crs")}</th><th>{t("ui.data.col_licence")}</th><th>{t("ui.data.col_status")}</th>
              </tr>
            </thead>
            <tbody>
              {DATASETS.map(([name, cust, fmt, ver, cov, crs, lic, loaded]) => (
                <tr key={name}>
                  <td lang="en"><strong>{name}</strong></td><td lang="en">{cust}</td><td>{fmt}</td><td>{ver}</td><td lang="en">{cov}</td><td>{crs}</td><td>{lic}</td>
                  <td>{loaded ? <StatusPill status="demo">{t("ui.status.demo")}</StatusPill> : <StatusPill status="unknown">{t("ui.status.not_loaded")}</StatusPill>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="flex flex-wrap gap-5">
        <Card as="section" className="flex min-w-0 flex-[999_1_560px] flex-col">
          <SectionTitle className="mb-2">{t("ui.data.open_items")}</SectionTitle>
          {OPEN.map((o) => (
            <div key={o} className="flex items-start gap-2.5 border-t border-hair py-2.5 text-sm leading-snug"><StatusPill status="unresolved">{t("ui.status.open")}</StatusPill><span lang="en">{o}</span></div>
          ))}
        </Card>
        <Card as="section" className="flex flex-[1_1_360px] flex-col gap-2.5">
          <SectionTitle>{t("ui.data.references")}</SectionTitle>
          <a className="text-sm" href="https://myplan.planmalaysia.gov.my/portal-main/publication-details?id=8">RFZPPN-2 Volume 1</a>
          <a className="text-sm" href="https://myplan.planmalaysia.gov.my/portal-main/publication-details?id=9">RFZPPN-2 Volume 2</a>
          <a className="text-sm" lang="en" href="https://www.water.gov.my/index.php/pages/view/693">JPS coastal engineering guidance</a>
          <p className="mb-0 mt-1.5 text-[13px] leading-normal text-muted">{t("ui.data.muo_note")}</p>
        </Card>
      </div>
    </main>
  );
}
