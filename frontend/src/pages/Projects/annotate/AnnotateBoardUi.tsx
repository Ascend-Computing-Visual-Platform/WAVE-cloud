import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { notifyComingSoon } from "@/lib/uiFeedback";
import { pe } from "../shared/projectM3Classes";
import { projectSortLabel } from "../shared/projectI18nUtils";
import {
  getBatchAnnotationStats,
  pct,
  type SortOption,
} from "./annotateBoardUtils";

const SORT_VALUES: SortOption[] = ["newest", "oldest", "name"];

export function M3SortSelect({
  value,
  onChange,
  "aria-label": ariaLabel,
  className,
}: {
  value: SortOption;
  onChange: (value: SortOption) => void;
  "aria-label"?: string;
  className?: string;
}) {
  const { t } = useTranslation("projects");
  const resolvedAriaLabel = ariaLabel ?? t("sort.sortBatchesAria");

  return (
    <Select value={value} onValueChange={(next) => onChange(next as SortOption)}>
      <SelectTrigger
        size="sm"
        aria-label={resolvedAriaLabel}
        className={cn(
          "h-9 min-w-[7.5rem] gap-2 rounded-[var(--radius-sm)] border bg-background px-3 shadow-none",
          pe.outline,
          "text-sm font-medium text-foreground",
          "hover:bg-[var(--state-hover)]",
          "focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20",
          "[&>svg.lucide-chevron-down]:hidden",
          className,
        )}
      >
        <SelectValue />
        <i className="far fa-chevron-down pointer-events-none text-xs text-muted-foreground" aria-hidden />
      </SelectTrigger>
      <SelectContent
        className={cn(
          "min-w-[var(--radix-select-trigger-width)] rounded-[var(--radius-md)] border bg-card p-1 shadow-md",
          pe.outline,
        )}
        position="popper"
        sideOffset={4}
      >
        {SORT_VALUES.map((opt) => (
          <SelectItem
            key={opt}
            value={opt}
            className={cn(
              "cursor-pointer rounded-[var(--radius-sm)] py-2 pl-2 pr-8 text-sm",
              "focus:bg-[var(--state-hover)] focus:text-foreground",
            )}
          >
            {projectSortLabel(opt)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function LockChip() {
  return (
    <span className="inline-flex size-5 items-center justify-center rounded-[var(--radius-xs)] bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-400">
      <i className="fas fa-lock text-[10px]" aria-hidden />
    </span>
  );
}

export function AnnotationJobProgressBar({
  projectSlug,
  batchId,
  showInfo = false,
  onInfoClick,
  className,
}: {
  projectSlug: string;
  batchId: string;
  showInfo?: boolean;
  onInfoClick?: () => void;
  className?: string;
}) {
  const { t } = useTranslation("projects");
  const stats = getBatchAnnotationStats(projectSlug, batchId);
  const { total, annotated, unannotated, rejected, approved } = stats;

  return (
    <div className={cn("relative", className)}>
      <div className="m3-progress-track">
        <div className="m3-progress-section m3-progress-section--annotated" style={{ width: `${pct(annotated, total)}%` }} />
        <div className="m3-progress-section m3-progress-section--approved" style={{ width: `${pct(approved, total)}%` }} />
        <div className="m3-progress-section m3-progress-section--rejected" style={{ width: `${pct(rejected, total)}%` }} />
        <div className="m3-progress-section m3-progress-section--unannotated" style={{ width: `${pct(unannotated, total)}%` }} />
      </div>
      <p className="py-1 text-xs font-medium text-foreground">
        {t("annotateBoard.imageCount", { count: total })}
      </p>
      <div className="m3-progress-legend">
        <span className="m3-progress-legend-dot m3-progress-legend-dot--annotated" />
        <span className="font-mono text-xs text-muted-foreground">
          {t("annotateBoard.annotatedCount", { count: annotated })}
        </span>
      </div>
      <div className="m3-progress-legend">
        <span className="m3-progress-legend-dot m3-progress-legend-dot--unannotated" />
        <span className="font-mono text-xs text-muted-foreground">
          {t("annotateBoard.unannotatedCount", { count: unannotated })}
        </span>
      </div>
      {showInfo ? (
        <div className="absolute bottom-0 right-0">
          <Button
            type="button"
            variant="secondary"
            size="icon-xs"
            className="size-5 rounded-[var(--radius-xs)] shadow-none"
            aria-label={t("annotateBoard.batchInfo")}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              e.preventDefault();
              onInfoClick?.();
            }}
          >
            <i className="fa-regular fa-info text-[10px]" aria-hidden />
          </Button>
        </div>
      ) : null}
    </div>
  );
}

export function ColumnHelpButton({ label }: { label: string }) {
  const { t } = useTranslation("projects");
  return (
    <div className="absolute right-2 top-2">
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        className="size-5 rounded-full text-muted-foreground shadow-none"
        aria-label={t("annotateBoard.columnHelp", { label })}
        onClick={() => notifyComingSoon(t("annotateBoard.columnHelp", { label }))}
      >
        <i className="far fa-question-circle text-xs" aria-hidden />
      </Button>
    </div>
  );
}

export function UserAvatarBadge({ name, size = "md" }: { name: string; size?: "sm" | "md" }) {
  return (
    <div
      className={cn(
        "flex items-center justify-center rounded-full bg-primary/15 font-medium text-primary",
        size === "sm" ? "size-8 text-xs" : "size-10 text-sm",
      )}
    >
      {name.charAt(0).toUpperCase()}
    </div>
  );
}

export function M3ImageTab({
  active,
  label,
  count,
  onClick,
}: {
  active: boolean;
  label: string;
  count: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      className={cn(
        "inline-flex items-center gap-2 rounded-[var(--radius-full)] px-3 py-1.5 text-sm font-medium shadow-none transition-colors",
        active
          ? "bg-[var(--menu-list-item-active-bg)] text-[var(--menu-list-item-active-fg)] active:bg-[var(--menu-list-item-pressed-bg)]"
          : "text-muted-foreground hover:bg-[var(--state-hover)] active:bg-[var(--state-pressed)] hover:text-foreground",
      )}
      onClick={onClick}
    >
      <span className="truncate whitespace-nowrap">{label}</span>
      <span
        className={cn(
          "rounded-[var(--radius-full)] px-1.5 py-0.5 font-mono text-[10px]",
          active
            ? "bg-primary/20 text-primary"
            : "bg-[var(--surface-container-highest)] text-muted-foreground",
        )}
      >
        {count}
      </span>
    </button>
  );
}
