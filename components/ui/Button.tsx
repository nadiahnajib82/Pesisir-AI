import Link from "next/link";

export type ButtonVariant = "primary" | "secondary";

const cls = (variant: ButtonVariant, className = "") => `btn btn-${variant} ${className}`.trim();

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant };

/** An action on this page. Use ButtonLink to go to another page. */
export function Button({ variant = "secondary", className, type = "button", ...rest }: ButtonProps) {
  return <button type={type} className={cls(variant, className)} {...rest} />;
}

type ButtonLinkProps = Omit<React.ComponentProps<typeof Link>, "className"> & { variant?: ButtonVariant; className?: string };

/** Navigation styled as a button. */
export function ButtonLink({ variant = "secondary", className, ...rest }: ButtonLinkProps) {
  return <Link className={cls(variant, className)} {...rest} />;
}
