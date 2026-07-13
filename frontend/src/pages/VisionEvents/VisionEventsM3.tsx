import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { LineTabs, type LineTabItem } from "@/components/ui/line-tabs";
import { cn } from "@/lib/utils";
import { ScrollAreaFill } from "@/components/ui/scroll-area";
import { ve } from "./visionEventsUiClasses";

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
      <div>
        <h1 className={ve.titleLg}>视觉事件</h1>
        <p className={ve.body}>
          汇总并理解各计算机视觉部署中的运行情况。
          <a
            href="https://docs.roboflow.com/deploy/vision-events"
            target="_blank"
            rel="noopener noreferrer"
            className="ml-1 font-medium text-primary underline-offset-4 hover:underline"
          >
            了解更多
          </a>
        </p>
      </div>
      {action}
    </div>
  );
}

export function VisionEventsPageShell({
  header,
  children,
}: {
  header?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      <ScrollAreaFill className="min-h-0 flex-1">
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-8 px-4 py-6 md:px-8">
          {header}
          {children}
        </div>
      </ScrollAreaFill>
    </div>
  );
}

export function VisionEventsBackButton({
  ariaLabel,
  onClick,
}: {
  ariaLabel: string;
  onClick: () => void;
}) {
  return (
    <Button
      type="button"
      variant="tonal"
      size="icon-sm"
      className="shrink-0 rounded-full"
      aria-label={ariaLabel}
      onClick={onClick}
    >
      <i className="far fa-arrow-left text-sm" aria-hidden />
    </Button>
  );
}

export function VisionEventsTabs<const T extends string>({
  tabs,
  active,
  onChange,
  variant = "underline",
  className,
}: {
  tabs: ReadonlyArray<LineTabItem<T>>;
  active: T;
  onChange: (id: T) => void;
  variant?: "underline" | "segmented";
  className?: string;
}) {
  return (
    <LineTabs
      tabs={tabs}
      active={active}
      onChange={onChange}
      variant={variant}
      className={className}
    />
  );
}

/** @deprecated Use VisionEventsTabs with variant="underline" */
export function VisionEventsLineTabs<const T extends string>({
  tabs,
  active,
  onChange,
  className,
}: {
  tabs: ReadonlyArray<LineTabItem<T>>;
  active: T;
  onChange: (id: T) => void;
  className?: string;
}) {
  return (
    <VisionEventsTabs
      tabs={tabs}
      active={active}
      onChange={onChange}
      variant="underline"
      className={className}
    />
  );
}

/** @deprecated Use VisionEventsTabs with variant="segmented" */
export function VisionEventsSegmentedTabs<const T extends string>({
  tabs,
  active,
  onChange,
}: {
  tabs: ReadonlyArray<LineTabItem<T>>;
  active: T;
  onChange: (id: T) => void;
}) {
  return (
    <VisionEventsTabs tabs={tabs} active={active} onChange={onChange} variant="segmented" />
  );
}

export function VisionEventsGuideSteps({
  steps,
  className,
}: {
  steps: readonly ReactNode[];
  className?: string;
}) {
  return (
    <ol className={cn("flex flex-col gap-2 pt-0.5", className)}>
      {steps.map((text, i) => (
        <li key={i} className="flex gap-3">
          <span className={ve.stepBadge} aria-hidden>
            {i + 1}
          </span>
          <div className={cn("flex-1", ve.body)}>{text}</div>
        </li>
      ))}
    </ol>
  );
}

export function VisionEventsWireUpPanel({ children }: { children: ReactNode }) {
  return (
    <div
      role="tabpanel"
      className="flex flex-col gap-4 rounded-[var(--radius-md)] bg-[var(--surface-container-high)] p-4"
    >
      {children}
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
        <VisionEventsBackButton ariaLabel="返回视觉事件列表" onClick={onBack} />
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
