import type { ButtonHTMLAttributes, ReactNode } from "react";
import { SunMedium } from "lucide-react";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

export function BrandLogo({ size = "md" }: { size?: "sm" | "md" }) {
  const box = size === "sm" ? "h-8 w-8 rounded-lg" : "h-9 w-9 rounded-xl";
  const icon = size === "sm" ? "h-4 w-4" : "h-5 w-5";
  const text = size === "sm" ? "text-lg" : "text-xl";

  return (
    <span className="inline-flex items-center gap-2.5 font-extrabold tracking-tight text-ink">
      <span
        className={`inline-grid place-items-center bg-gradient-to-br from-primary to-secondary text-white shadow-sm ${box}`}
      >
        <SunMedium className={icon} aria-hidden="true" />
      </span>
      <span className={text}>SolarIQ</span>
    </span>
  );
}

export function Button({
  children,
  secondary,
  variant,
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  secondary?: boolean;
  variant?: ButtonVariant;
}) {
  const resolved: ButtonVariant = variant ?? (secondary ? "secondary" : "primary");
  const variantClass =
    resolved === "secondary"
      ? "button-secondary"
      : resolved === "ghost"
        ? "button-ghost"
        : resolved === "danger"
          ? "button-danger"
          : "button";

  return (
    <button className={`${variantClass} ${className}`.trim()} {...props}>
      {children}
    </button>
  );
}

export function Card({
  children,
  className = "",
  blue = false
}: {
  children: ReactNode;
  className?: string;
  blue?: boolean;
}) {
  return <section className={`${blue ? "card-blue" : "card"} ${className}`.trim()}>{children}</section>;
}

export function PageHeader({
  title,
  detail,
  actions
}: {
  title: string;
  detail: string;
  actions?: ReactNode;
}) {
  return (
    <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">{title}</h1>
        <p className="mt-1 text-sm text-muted sm:text-base">{detail}</p>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
    </header>
  );
}

export function Badge({
  children,
  tone = "neutral"
}: {
  children: ReactNode;
  tone?: "neutral" | "blue" | "success" | "warning" | "danger";
}) {
  const styles = {
    neutral: "border-border bg-slate-100 text-slate-700",
    blue: "border-blue-200 bg-blue-50 text-blue-700",
    success: "border-emerald-200 bg-emerald-50 text-success",
    warning: "border-amber-200 bg-amber-50 text-warning",
    danger: "border-red-200 bg-red-50 text-danger"
  };

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${styles[tone]}`}
    >
      {children}
    </span>
  );
}

export function MetricCard({
  label,
  value,
  unit,
  detail,
  icon
}: {
  label: string;
  value: string;
  unit?: string;
  detail?: string;
  icon?: ReactNode;
}) {
  return (
    <Card className="flex flex-col justify-between">
      <div className="flex items-start justify-between gap-3">
        <span className="text-xs font-semibold uppercase tracking-wider text-muted">{label}</span>
        {icon && (
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-primary">
            {icon}
          </span>
        )}
      </div>
      <div className="mt-3 text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
        {value}
        {unit && <span className="ml-1 text-sm font-medium text-muted">{unit}</span>}
      </div>
      {detail && <p className="mt-1.5 text-xs text-muted">{detail}</p>}
    </Card>
  );
}

export function AlertBanner({
  title,
  children,
  tone = "info"
}: {
  title?: string;
  children: ReactNode;
  tone?: "info" | "warning" | "danger" | "success";
}) {
  const styles = {
    info: "border-l-4 border-primary bg-blue-50 text-blue-900",
    warning: "border-l-4 border-warning bg-amber-50 text-amber-900",
    danger: "border-l-4 border-danger bg-red-50 text-red-900",
    success: "border-l-4 border-success bg-emerald-50 text-emerald-900"
  };

  return (
    <div className={`rounded-lg p-4 text-sm ${styles[tone]}`}>
      {title && <p className="font-semibold">{title}</p>}
      <div className={title ? "mt-1" : ""}>{children}</div>
    </div>
  );
}

export function State({
  children,
  tone = "neutral"
}: {
  children: ReactNode;
  tone?: "neutral" | "danger";
}) {
  return (
    <Card className={tone === "danger" ? "border-red-200 bg-red-50/70 text-danger" : "text-muted"}>
      {children}
    </Card>
  );
}
