type CardProps = React.HTMLAttributes<HTMLElement> & { as?: "div" | "section" | "article" | "aside"; tone?: "default" | "panel" | "success" | "danger-outline" };

const TONES = {
  default: "",
  panel: "bg-panel",
  success: "border-[var(--color-ok-line)] bg-[var(--color-ok-bg)]",
  "danger-outline": "border-2 border-dashed border-[var(--color-no-fg)]",
} as const;

export function Card({ as: Tag = "div", tone = "default", className = "", ...rest }: CardProps) {
  return <Tag className={`card ${TONES[tone]} ${className}`.trim()} {...rest} />;
}

/** Small upper-case label above a value or section. */
export function Eyebrow({ as: Tag = "span", className = "", ...rest }: React.HTMLAttributes<HTMLElement> & { as?: "span" | "div" | "h2" | "h3" | "legend" }) {
  return <Tag className={`lbl ${className}`.trim()} {...rest} />;
}

/** A labelled headline number, as on the results and scorecard pages. */
export function StatCard({ label, value, children, size = "lg", className = "" }: { label: React.ReactNode; value: React.ReactNode; children?: React.ReactNode; size?: "md" | "lg"; className?: string }) {
  return (
    <Card className={`flex flex-col gap-2 ${size === "md" ? "p-4" : ""} ${className}`}>
      <Eyebrow>{label}</Eyebrow>
      <span className={`font-display font-bold text-navy ${size === "md" ? "text-3xl" : "text-4xl"}`}>{value}</span>
      {children}
    </Card>
  );
}

export function PageTitle({ className = "", ...rest }: React.HTMLAttributes<HTMLHeadingElement>) {
  return <h1 className={`m-0 font-display text-[28px] font-semibold text-navy ${className}`.trim()} {...rest} />;
}

export function SectionTitle({ className = "", ...rest }: React.HTMLAttributes<HTMLHeadingElement>) {
  return <h2 className={`m-0 font-display text-lg font-semibold ${className}`.trim()} {...rest} />;
}
