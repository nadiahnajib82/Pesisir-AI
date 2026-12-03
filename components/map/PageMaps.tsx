"use client";

// Map islands for Server Component pages: the label comes from the active catalogue.

import { useT } from "@/components/i18n/I18nProvider";
import { SiteMap } from "./SiteMap";

/** Module 1: UPZP overview with the erosion and ecosystem layers. */
export function VulnerabilityMap() {
  const t = useT();
  return <SiteMap label={t("ui.map.label")} overview defaultLayers={["erosion", "sensitive-ecosystems"]} />;
}
