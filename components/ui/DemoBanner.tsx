// The demo banner (principle P9): shown on every page while any data or rule is demo or draft.

export function DemoBanner({ badge, text, compact = false, className = "" }: { badge: string; text: string; compact?: boolean; className?: string }) {
  if (compact) {
    return (
      <div role="note" className="demo-banner rounded border px-2 py-1.5 text-[10px] font-semibold">
        {badge} · {text}
      </div>
    );
  }
  return (
    <div role="note" className={`demo-banner flex flex-wrap items-center gap-x-3 gap-y-2 border-b px-4 py-2 text-[13px] sm:px-7 ${className}`.trim()}>
      <b className="rounded bg-[#6E3D00] px-2 py-0.5 text-[11px] tracking-wider text-white">{badge}</b>
      <span>{text}</span>
    </div>
  );
}
