import type { Metadata } from "next";
import { Inter, Space_Grotesk } from "next/font/google";
import { notFound } from "next/navigation";

import "../globals.css";
import { Header } from "@/components/Header";
import { I18nProvider } from "@/components/i18n/I18nProvider";
import { DemoBanner } from "@/components/ui";
import { getCatalogue, getTranslator } from "@/lib/i18n/catalogues";
import { isLocale, LOCALES } from "@/lib/i18n/locales";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const space = Space_Grotesk({ variable: "--font-space", subsets: ["latin"], weight: ["500", "600", "700"] });

export function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: LayoutProps<"/[locale]">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = getTranslator(locale);
  return {
    title: t("ui.meta.title"),
    description: t("ui.meta.description"),
    alternates: { languages: Object.fromEntries(LOCALES.map((l) => [l, `/${l}`])) },
  };
}

export default async function LocaleLayout({ children, params }: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getTranslator(locale);
  return (
    <html lang={locale} className={`${inter.variable} ${space.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">
        <I18nProvider locale={locale} catalogue={getCatalogue(locale)}>
          <a href="#content" className="skip-link no-print">{t("ui.common.skip_to_content")}</a>
          <Header />
          {/* Not printed: the A4 report repeats its own demo banner on every page. */}
          <DemoBanner badge={t("ui.demo.badge")} text={t("ui.demo.banner")} className="no-print" />
          <div id="content" className="flex flex-1 flex-col">{children}</div>
        </I18nProvider>
      </body>
    </html>
  );
}
