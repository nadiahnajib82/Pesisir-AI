/** A horizontal bar for a 0–100 share (e.g. coverage). Its value is also given as text by the caller. */
export function Meter({ pct, label, tone = "teal" }: { pct: number; label: string; tone?: "teal" | "ocean" }) {
  const width = Math.max(0, Math.min(100, pct));
  return (
    <div role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={width} className="h-2.5 overflow-hidden rounded bg-[#E6EDF2]">
      <div className={`h-full rounded ${tone === "teal" ? "bg-teal" : "bg-ocean"}`} style={{ width: `${width}%` }} />
    </div>
  );
}
