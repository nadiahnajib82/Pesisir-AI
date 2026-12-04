// The data & methodology catalogue on /data (T-17): config versions, datasets, what is not
// available, and the open validation items, all from the DataCatalogue (T-15).

import { Card, Notice, SectionTitle, StatusPill, type StatusKind } from "@/components/ui";
import type { ConfigSummary, DataCatalogue, OpenItemEntry } from "@/lib/geo/catalogue";
import type { Translator } from "@/lib/i18n/format";
import { formatDate } from "@/lib/i18n/numbers";

const OPEN_STATE: Record<OpenItemEntry["state"], StatusKind> = { open: "unresolved", in_progress: "unresolved", resolved: "verified" };

/** The catalogue as cards and tables. No hooks: renders on the server with the page's translator. */
export function CatalogueView({ catalogue, t }: { catalogue: DataCatalogue; t: Translator }) {
  const configs: [string, ConfigSummary][] = [
    ["ui.data.methodology", catalogue.config.methodology],
    ["ui.data.dsi", catalogue.config.dsiConfig],
    ["ui.data.rules", catalogue.config.rules],
  ];
  return (
    <>
      <section className="grid grid-cols-[repeat(auto-fit,minmax(260px,1fr))] gap-4">
        {configs.map(([label, c]) => (
          <Card key={label} className="flex flex-col gap-2">
            <span className="lbl">{t(label)}</span>
            <strong className="text-base">{t.msg(c.title)} · v{c.version}</strong>
            <span className="text-[13px] text-muted">{t.msg(c.summary)}</span>
            <StatusPill status={c.status === "verified" ? "verified" : "draft"} className="self-start">{t(`ui.status.${c.status}`)}</StatusPill>
          </Card>
        ))}
      </section>

      <Card as="section" className="overflow-hidden p-0">
        <div className="p-4"><SectionTitle>{t("ui.data.datasets")}</SectionTitle></div>
        {catalogue.datasets === null ? (
          <div className="px-4 pb-4"><Notice tone="warning" role="status">{catalogue.datasetsError ? t.msg(catalogue.datasetsError) : t("data.datasets_unavailable")}</Notice></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table min-w-[980px]">
              <thead>
                <tr>
                  <th>{t("ui.data.col_dataset")}</th><th>{t("ui.data.col_custodian")}</th><th>{t("ui.data.col_format")}</th><th>{t("ui.data.col_version")}</th>
                  <th>{t("ui.data.col_coverage")}</th><th>{t("ui.data.col_crs")}</th><th>{t("ui.data.col_licence")}</th><th>{t("ui.data.col_status")}</th>
                </tr>
              </thead>
              <tbody>
                {catalogue.datasets.map((d) => (
                  <tr key={`${d.id}@${d.version}`}>
                    <td>
                      <strong>{d.title}</strong>
                      {d.limitations.length > 0 && <ul className="m-0 mt-1 list-disc pl-4 text-xs text-muted">{d.limitations.map((l, i) => <li key={i}>{l}</li>)}</ul>}
                    </td>
                    <td>{d.custodian}</td>
                    <td>{d.format ? t(`ui.data.format.${d.format}`) : t("ui.data.not_recorded")}</td>
                    <td>{d.version}{d.published ? ` · ${formatDate(d.published, t.locale)}` : ""}</td>
                    <td>{d.coverage}</td>
                    <td>{d.sourceCrs}</td>
                    <td>{d.licence}</td>
                    <td className="flex flex-wrap gap-1">
                      {d.isDemo && <StatusPill status="demo">{t("ui.status.demo")}</StatusPill>}
                      <StatusPill status={d.status === "verified" ? "verified" : "draft"}>{t(`ui.status.${d.status}`)}</StatusPill>
                    </td>
                  </tr>
                ))}
                {(catalogue.notAvailable ?? []).map((n) => (
                  <tr key={n.kind === "layer" ? `layer:${n.layerId}` : `pin:${n.datasetId}@${n.version}`}>
                    <td colSpan={7}><strong>{n.kind === "layer" ? t(`layer.${n.layerId}`) : `${n.datasetId} ${n.version}`}</strong><div className="text-xs text-muted">{t.msg(n.reason)}</div></td>
                    <td><StatusPill status="unknown">{t("ui.status.not_loaded")}</StatusPill></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card as="section" className="flex flex-col">
        <div className="mb-2 flex flex-wrap items-center gap-2.5">
          <SectionTitle>{t("ui.data.open_items")}</SectionTitle>
          <span className="text-xs text-muted">{t("ui.data.open_items_updated", { date: formatDate(catalogue.openItems.updated, t.locale) })}</span>
        </div>
        {catalogue.openItems.items.map((o) => (
          <div key={o.id} className="flex flex-wrap items-start gap-2.5 border-t border-hair py-2.5 text-sm leading-snug">
            <StatusPill status={OPEN_STATE[o.state]}>{t(`ui.data.open_state.${o.state}`)}</StatusPill>
            <span className="flex min-w-[240px] flex-1 flex-col gap-0.5">
              <span>{t.msg(o.title)}</span>
              <span className="text-xs text-muted">{[o.agency, o.owner, o.targetDate ? formatDate(o.targetDate, t.locale) : null].filter(Boolean).join(" · ") || t("ui.data.no_owner")}</span>
            </span>
          </div>
        ))}
      </Card>
    </>
  );
}
