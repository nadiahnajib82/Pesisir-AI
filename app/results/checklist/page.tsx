import type { Metadata } from "next";
import { Notice } from "@/components/mock";

export const metadata: Metadata = { title: "Submission checklist · PesisirAI mockup" };

interface Item { title: string; agency: string; status: string; statusCls: string; trigger: string; applies: string; source: string }

const CONDITIONAL: Item[] = [
  { title: "Coastal engineering / hydraulic study", agency: "JPS", status: "Draft rule", statusCls: "pill-draft", trigger: "coastal engineering works selected", applies: "yes", source: "JPS coastal engineering guidance" },
  { title: "Drainage and stormwater assessment", agency: "JPS / PBT", status: "Draft rule", statusCls: "pill-draft", trigger: "drainage outfall to sea", applies: "yes", source: "[Source TBC]" },
  { title: "Ecological assessment and consultation", agency: "Environmental agency", status: "Draft rule", statusCls: "pill-draft", trigger: "mangrove within 500 m", applies: "yes", source: "[Source TBC]" },
  { title: "Development Proposal Report (LCP)", agency: "PBT / PLANMalaysia", status: "Draft rule", statusCls: "pill-draft", trigger: "planning application, where applicable", applies: "yes", source: "Act 172 · [section TBC]" },
];

const TO_CONFIRM: Item[] = [
  { title: "Coastal erosion assessment", agency: "JPS", status: "Unresolved", statusCls: "pill-unk", trigger: "erosion on adjacent segment", applies: "unknown · confirm with JPS", source: "[Source TBC]" },
  { title: "EIA screening", agency: "JAS", status: "Unresolved", statusCls: "pill-unk", trigger: "activity may be prescribed", applies: "unknown · not every coastal project needs an EIA", source: "[Source TBC]" },
  { title: "Geological / geotechnical assessment", agency: "JMG", status: "Data missing", statusCls: "pill-unk", trigger: "geology layer not loaded", applies: "unknown", source: "[Source TBC]" },
];

function ItemRow({ item }: { item: Item }) {
  return (
    <label className="flex items-start gap-3.5 border-t border-hair py-4">
      <input type="checkbox" className="mt-0.5 h-5 w-5 flex-none accent-teal" />
      <span className="flex-1">
        <span className="flex flex-wrap items-center gap-2">
          <strong className="text-[15px]">{item.title}</strong>
          <span className="pill pill-info">{item.agency}</span>
          <span className={`pill ${item.statusCls}`}>{item.status}</span>
        </span>
        <span className="mt-1.5 grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-x-5 gap-y-1 text-xs text-muted">
          <span><b className="font-semibold text-body">Trigger:</b> {item.trigger}</span>
          <span><b className="font-semibold text-body">Applies:</b> {item.applies}</span>
          <span><b className="font-semibold text-body">Source:</b> {item.source}</span>
        </span>
      </span>
    </label>
  );
}

export default function ChecklistPage() {
  return (
    <>
      <p className="m-0 max-w-[860px] text-sm leading-normal text-body">Technical studies, documents and agency referrals for this site, development type and activities. An item is marked <strong>required</strong> only when a verified rule for this jurisdiction applies. Always confirm with the local OSC checklist.</p>

      <section className="card flex flex-col gap-1">
        <div className="mb-2.5 flex flex-wrap items-center gap-2.5"><h2 className="m-0 font-display text-lg font-semibold">Required</h2><span className="pill pill-info">0 items</span></div>
        <Notice>No verified rules are loaded for this jurisdiction yet, so no item can be marked required.</Notice>
      </section>

      <section className="card flex flex-col">
        <div className="mb-1.5 flex flex-wrap items-center gap-2.5"><h2 className="m-0 font-display text-lg font-semibold">Conditional</h2><span className="pill pill-cond">4 items · triggered by draft rules</span></div>
        {CONDITIONAL.map((i) => <ItemRow key={i.title} item={i} />)}
      </section>

      <section className="card flex flex-col">
        <div className="mb-1.5 flex flex-wrap items-center gap-2.5"><h2 className="m-0 font-display text-lg font-semibold">To confirm</h2><span className="pill pill-unk">3 items · missing data or unresolved rule</span></div>
        {TO_CONFIRM.map((i) => <ItemRow key={i.title} item={i} />)}
      </section>
    </>
  );
}
