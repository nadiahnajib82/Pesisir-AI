import { AlertIcon, CheckIcon, InfoIcon } from "./icons";

export type NoticeTone = "info" | "success" | "warning";

const TONES: Record<NoticeTone, { box: string; icon: string; Icon: typeof InfoIcon }> = {
  info: { box: "bg-[#EEF4F8] text-body", icon: "text-ocean", Icon: InfoIcon },
  success: { box: "border border-[var(--color-ok-line)] bg-[var(--color-ok-bg)] text-[var(--color-ok-fg)]", icon: "", Icon: CheckIcon },
  warning: { box: "border border-[#F1D29B] bg-[#FFF4E0] text-[#6E3D00]", icon: "", Icon: AlertIcon },
};

/** A short message in a tinted box, with an icon that matches its tone. */
export function Notice({ tone = "info", children, className = "", role }: { tone?: NoticeTone; children: React.ReactNode; className?: string; role?: "status" | "alert" | "note" }) {
  const t = TONES[tone];
  return (
    <div role={role} className={`flex gap-2.5 rounded-[10px] p-3.5 text-[13px] leading-normal ${t.box} ${className}`.trim()}>
      <t.Icon size={18} className={`mt-px flex-none ${t.icon}`} />
      <div>{children}</div>
    </div>
  );
}
