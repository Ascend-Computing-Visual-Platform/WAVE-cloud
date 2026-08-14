import type { ReactNode } from "react";
import { emptyStateClass } from "@/lib/m3Classes";
import { cn } from "@/lib/utils";

export const artifactClass =
  "rounded-md bg-[var(--surface-container-high)] px-2 py-1 text-[11px] text-muted-foreground";

export function StatusBanner({ tone, lines }: { tone: "error" | "warn"; lines: string[] }) {
  const color =
    tone === "error"
      ? "border-destructive/40 bg-destructive/10 text-destructive"
      : "border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-200";
  return (
    <div className={`rounded-md border px-3 py-2 text-sm ${color}`}>
      {lines.map((line) => (
        <div key={line}>{line}</div>
      ))}
    </div>
  );
}

export function EmptyLine({ text }: { text: string }) {
  return (
    <div className={cn(emptyStateClass, "gap-0 py-4")}>
      <p className="text-sm text-muted-foreground">{text}</p>
    </div>
  );
}

export function StepHeader({
  title,
  description,
}: {
  title: string;
  description?: string;
}) {
  return (
    <div className="flex flex-col gap-1">
      <h2 className="text-2xl font-semibold tracking-tight text-foreground">{title}</h2>
      {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
    </div>
  );
}

export function StepField({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm font-medium text-foreground">{label}</span>
      {children}
    </div>
  );
}

export function SubSection({
  title,
  icon,
  children,
}: {
  title?: string;
  icon?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3">
      {title ? (
        <h3 className="flex items-center gap-2 text-base font-semibold">
          <i className={`fa-solid ${icon ?? "fa-cube"} text-primary`} />
          {title}
        </h3>
      ) : null}
      {children}
    </div>
  );
}
