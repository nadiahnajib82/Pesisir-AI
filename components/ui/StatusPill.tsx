// Status pill: colour + text label + icon, never colour alone (ARCHITECTURE.md §11.2).
// `unknown`, `unresolved` and `demo` each have their own look, so they cannot be confused
// with each other or with a pass:
// - unknown:    solid slate-indigo, question mark
// - unresolved: white with a dashed indigo border, hourglass
// - demo:       amber stripes, flask
// - draft:      white with a dashed amber border, pencil

import { AlertIcon, CheckIcon, CrossIcon, DashIcon, FlaskIcon, HalfIcon, HourglassIcon, InfoIcon, PencilIcon, QuestionIcon, ShieldIcon, StopIcon } from "./icons";

export const STATUS_KINDS = [
  "meets",
  "conditional",
  "does_not_meet",
  "insufficient_information",
  "not_applicable",
  "unknown",
  "unresolved",
  "demo",
  "draft",
  "verified",
  "triggered",
  "not_triggered",
  "prohibited",
  "advisory",
  "info",
] as const;

export type StatusKind = (typeof STATUS_KINDS)[number];

type Icon = (p: { size?: number; className?: string }) => React.ReactElement;

export const STATUS_STYLE: Record<StatusKind, { className: string; Icon: Icon }> = {
  meets: { className: "pill-ok", Icon: CheckIcon },
  not_triggered: { className: "pill-ok", Icon: CheckIcon },
  conditional: { className: "pill-cond", Icon: HalfIcon },
  does_not_meet: { className: "pill-no", Icon: CrossIcon },
  triggered: { className: "pill-no", Icon: AlertIcon },
  prohibited: { className: "pill-stop", Icon: StopIcon },
  insufficient_information: { className: "pill-unk", Icon: QuestionIcon },
  unknown: { className: "pill-unk", Icon: QuestionIcon },
  unresolved: { className: "pill-unres", Icon: HourglassIcon },
  not_applicable: { className: "pill-na", Icon: DashIcon },
  demo: { className: "pill-demo", Icon: FlaskIcon },
  draft: { className: "pill-draft", Icon: PencilIcon },
  verified: { className: "pill-verified", Icon: ShieldIcon },
  advisory: { className: "pill-info", Icon: InfoIcon },
  info: { className: "pill-info", Icon: InfoIcon },
};

export function StatusPill({ status, children, className = "" }: { status: StatusKind; children: React.ReactNode; className?: string }) {
  const { className: tone, Icon } = STATUS_STYLE[status];
  return (
    <span className={`pill ${tone} ${className}`} data-status={status}>
      <Icon size={13} className="flex-none" />
      <span>{children}</span>
    </span>
  );
}

/** A neutral tag with no status meaning (e.g. an agency name). */
export function Tag({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <span className={`pill pill-tag ${className}`}>{children}</span>;
}
