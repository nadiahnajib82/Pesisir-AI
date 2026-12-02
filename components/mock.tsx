// Shared pieces for the static screen mockups. All values are illustrative demo data.
import Link from "next/link";

export const SITE = {
  name: "Demo Site A · Tourism",
  line: "[Pilot district], [Pilot state] · 0.0000, 0.0000 · 4.62 ha · UPZP [ID]",
};

export function CheckIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2" fill="none" />
      <path d="M8 12l3 3 5-6" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Notice({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex gap-2.5 rounded-[10px] bg-[#EEF4F8] p-3.5 text-[13px] leading-normal text-body">
      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" className="mt-px flex-none text-ocean">
        <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2" fill="none" />
        <path d="M12 11v6M12 7.5v.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
      <div>{children}</div>
    </div>
  );
}

export function ResultsHeader() {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex flex-col gap-1.5">
        <span className="lbl">Development suitability results</span>
        <h1 className="m-0 font-display text-[28px] font-semibold text-navy">{SITE.name}</h1>
        <span className="text-[13px] text-muted">{SITE.line} · assessed 2 Dec 2026</span>
      </div>
      <div className="flex flex-wrap gap-2.5">
        <Link className="btn btn-secondary" href="/suitability">Edit inputs</Link>
        <Link className="btn btn-primary" href="/report">Print / save PDF</Link>
      </div>
    </div>
  );
}

const LAND = "M0 0H1000V200C900 230 820 190 730 260C640 330 580 290 500 370C430 440 370 420 290 500C220 570 140 550 60 630L0 680Z";
const COAST = "M1000 200C900 230 820 190 730 260C640 330 580 290 500 370C430 440 370 420 290 500C220 570 140 550 60 630L0 680";

/** Illustrative map drawing. Not real geography. */
export function MockMap({ variant, label }: { variant: "home" | "vulnerability" | "site"; label: string }) {
  return (
    <svg viewBox="0 0 1000 800" preserveAspectRatio="xMidYMid slice" role="img" aria-label={label} className="absolute inset-0 h-full w-full">
      <rect width="1000" height="800" fill="#CFE6F2" />
      <path d={LAND} fill="#EEF3EA" />
      {variant === "site" && <path d={COAST} fill="none" stroke="#C2410C" strokeOpacity=".18" strokeWidth="70" />}
      <path d={COAST} fill="none" stroke="#7FA7BF" strokeWidth="3" />
      <path d="M300 40L360 300M600 60L640 300" fill="none" stroke="#D5DECF" strokeWidth="6" />
      {variant === "home" && (
        <>
          <path d="M210 250L900 120L960 380L420 560L170 520Z" fill="#0F7C7E" fillOpacity=".06" stroke="#0F7C7E" strokeWidth="3" strokeDasharray="14 8" />
          {["M420 300L600 260L640 390L470 450Z", "M620 240L800 200L840 320L660 360Z", "M240 420L420 380L460 500L290 540Z"].map((d) => (
            <path key={d} d={d} fill="#0B5CAD" fillOpacity=".1" stroke="#0B5CAD" strokeWidth="2" strokeDasharray="6 5" />
          ))}
          <circle cx="530" cy="350" r="9" fill="#0B3B5C" stroke="#fff" strokeWidth="3" />
          <text x="472" y="330" fontSize="16" fontWeight="600" fill="#0B3B5C">Selected point</text>
          <text x="610" y="160" fontSize="16" fontWeight="600" fill="#0F6466">Pilot coverage (demo)</text>
        </>
      )}
      {variant === "vulnerability" && (
        <>
          {["M620 240L800 200L840 320L660 360Z", "M240 420L420 380L460 500L290 540Z"].map((d) => (
            <path key={d} d={d} fill="#0B5CAD" fillOpacity=".08" stroke="#0B5CAD" strokeWidth="2" strokeDasharray="6 5" />
          ))}
          <path d="M420 300L600 260L640 390L470 450Z" fill="#0B5CAD" fillOpacity=".22" stroke="#0B3B5C" strokeWidth="4" />
          <path d="M500 370C540 330 570 310 600 300" fill="none" stroke="#C2410C" strokeWidth="9" strokeLinecap="round" />
          <path d="M330 470C360 440 400 425 430 420" fill="none" stroke="#C2410C" strokeWidth="9" strokeLinecap="round" />
          <ellipse cx="560" cy="400" rx="40" ry="16" fill="#3F8F4E" fillOpacity=".55" />
          <ellipse cx="760" cy="290" rx="34" ry="14" fill="#3F8F4E" fillOpacity=".55" />
          <rect x="455" y="250" width="150" height="30" rx="6" fill="#0B3B5C" />
          <text x="468" y="271" fontSize="15" fontWeight="700" fill="#fff">UPZP [ID] · selected</text>
        </>
      )}
      {variant === "site" && (
        <>
          <path d="M500 370C540 330 570 310 600 300" fill="none" stroke="#C2410C" strokeWidth="9" strokeLinecap="round" />
          <path d="M455 250L590 225L612 318L520 345L470 330Z" fill="#0F7C7E" fillOpacity=".25" stroke="#0F7C7E" strokeWidth="4" strokeLinejoin="round" />
          {[[455, 250], [590, 225], [612, 318], [520, 345], [470, 330]].map(([x, y]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r="8" fill="#fff" stroke="#0F7C7E" strokeWidth="4" />
          ))}
          <rect x="478" y="268" width="104" height="32" rx="6" fill="#0B3B5C" />
          <text x="492" y="290" fontSize="16" fontWeight="700" fill="#fff">4.62 ha</text>
          <text x="660" y="380" fontSize="15" fontWeight="600" fill="#9A3412">Coastal setback zone (draft)</text>
        </>
      )}
    </svg>
  );
}
