import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ve } from "./visionEventsM3Classes";

export function VisionEventsPageIcon() {
  return (
    <div
      className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface-container-high)] text-primary"
      aria-hidden
    >
      <i className="far fa-chart-column text-lg" />
    </div>
  );
}

export function VisionEventsListTitle({ action }: { action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div className="flex min-w-0 items-center gap-3">
        <VisionEventsPageIcon />
        <h1 className={ve.titleLg}>视觉事件</h1>
      </div>
      {action}
    </div>
  );
}

export function VisionEventsLineTabs<const T extends string>({
  tabs,
  active,
  onChange,
  className,
}: {
  tabs: ReadonlyArray<{ readonly id: T; label: string; icon: string }>;
  active: T;
  onChange: (id: T) => void;
  className?: string;
}) {
  return (
    <div
      role="tablist"
      className={cn("flex gap-0 border-b border-[var(--outline-variant)]", className)}
    >
      {tabs.map((t) => {
        const selected = active === t.id;
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={selected}
            className={cn(
              "relative flex items-center gap-2 px-4 py-3 text-sm font-medium transition-[color,background-color] duration-200",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
              selected
                ? "text-primary after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:rounded-full after:bg-primary"
                : "text-muted-foreground hover:bg-[var(--state-hover)] hover:text-foreground",
            )}
            onClick={() => onChange(t.id)}
          >
            <i className={cn("far text-xs", t.icon)} aria-hidden />
            {t.label}
          </button>
        );
      })}
    </div>
  );
}

/** M3 分段 Tab（接入方式：工作流 / API / 边缘） */
export function VisionEventsSegmentedTabs<const T extends string>({
  tabs,
  active,
  onChange,
}: {
  tabs: ReadonlyArray<{ readonly id: T; label: string; icon: string }>;
  active: T;
  onChange: (id: T) => void;
}) {
  return (
    <div
      role="tablist"
      className="flex gap-1 rounded-[var(--radius-md)] border border-[var(--outline-variant)] bg-[var(--surface-container-highest)] p-1"
    >
      {tabs.map((t) => {
        const selected = active === t.id;
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={selected}
            className={cn(
              "flex flex-1 items-center justify-center gap-2 rounded-[var(--radius-sm)] px-3 py-2 text-sm font-medium transition-[background-color,color] duration-200",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              selected
                ? "bg-card text-primary shadow-none"
                : "text-muted-foreground hover:bg-[var(--state-hover)] hover:text-foreground",
            )}
            onClick={() => onChange(t.id)}
          >
            <i className={cn("far text-xs", t.icon)} aria-hidden />
            {t.label}
          </button>
        );
      })}
    </div>
  );
}

export function VisionEventsStatusBanner({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex min-h-16 items-center justify-center gap-3 rounded-[var(--radius-md)] border px-4 py-5 text-center",
        ve.outline,
        "bg-[var(--surface-container-high)]",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function VisionEventsDetailBreadcrumb({
  useCaseName,
  onBack,
  actions,
}: {
  useCaseName: string;
  onBack: () => void;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start gap-4">
      <div className="flex min-w-0 flex-1 items-center gap-3 pb-2 pt-2 md:pt-4">
        <Button
          type="button"
          variant="tonal"
          size="icon-sm"
          className="shrink-0 rounded-full"
          aria-label="返回视觉事件列表"
          onClick={onBack}
        >
          <i className="far fa-arrow-left text-sm" aria-hidden />
        </Button>
        <div className="flex min-w-0 flex-1 flex-col truncate">
          <span className={cn(ve.label, "normal-case tracking-normal")}>视觉事件</span>
          <span className={cn(ve.titleMd, "truncate")} title={useCaseName}>
            {useCaseName}
          </span>
        </div>
      </div>
      {actions ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2 pb-2">{actions}</div>
      ) : null}
    </div>
  );
}

export function VisionEventsTableWrap({ children }: { children: ReactNode }) {
  return <div className={ve.card}>{children}</div>;
}

export function VisionEventsChipFilter({
  label,
  onClick,
}: {
  label: string;
  onClick: () => void;
}) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className="gap-1.5 rounded-full border-dashed border-[var(--outline-variant)] bg-transparent text-muted-foreground hover:bg-[var(--state-hover)] hover:text-foreground"
      onClick={onClick}
    >
      <i className="far fa-plus text-[10px]" aria-hidden />
      {label}
    </Button>
  );
}
