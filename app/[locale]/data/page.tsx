import { connection } from "next/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { CatalogueView } from "@/components/data/CatalogueView";
import { Card, PageTitle, SectionTitle } from "@/components/ui";
import { readDataCatalogue } from "@/lib/geo/queries/data-catalogue";
import { getTranslator } from "@/lib/i18n/catalogues";
import type { Locale } from "@/lib/i18n/locales";
import { pageMetadata } from "@/lib/i18n/metadata";
import { localeParam } from "@/lib/i18n/page";

export const generateMetadata = pageMetadata("ui.data.page_title");

// /data (T-17, T-15): the same catalogue GET /api/data serves, read on the server. Nothing here is
// hard-coded: datasets, versions, counts and open items come from the pins, config and database.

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
      <Suspense fallback={<Card><p role="status" className="m-0 text-sm text-muted">{t("ui.data.loading")}</p></Card>}>
        <Catalogue locale={locale} />
      </Suspense>
      <Card as="section" className="flex flex-col gap-2.5">
        <SectionTitle>{t("ui.data.references")}</SectionTitle>
        <a className="text-sm" href="https://myplan.planmalaysia.gov.my/portal-main/publication-details?id=8">RFZPPN-2 Volume 1</a>
        <a className="text-sm" href="https://myplan.planmalaysia.gov.my/portal-main/publication-details?id=9">RFZPPN-2 Volume 2</a>
        <a className="text-sm" href="https://www.water.gov.my/index.php/pages/view/693">{t("ui.data.jps_guidance")}</a>
        <p className="mb-0 mt-1.5 text-[13px] leading-normal text-muted">{t("ui.data.muo_note")}</p>
      </Card>
    </main>
  );
}

async function Catalogue({ locale }: { locale: Locale }) {
  await connection();
  const { catalogue } = await readDataCatalogue("/[locale]/data");
  return <CatalogueView catalogue={catalogue} t={getTranslator(locale)} />;
}
