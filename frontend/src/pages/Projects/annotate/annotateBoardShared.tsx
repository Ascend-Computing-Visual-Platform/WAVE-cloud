import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { notifyComingSoon } from "@/lib/uiFeedback";
import { getBatchImages, type ProjectBatch, type ProjectImage } from "../shared/projectDatasetStore";
import { pe } from "../shared/projectM3Classes";

export type SortOption = "newest" | "oldest" | "name";

export type BatchAnnotationStats = {
  total: number;
  annotated: number;
  unannotated: number;
  rejected: number;
  approved: number;
};

export function sortBatches(batches: ProjectBatch[], sortBy: SortOption): ProjectBatch[] {
  const list = [...batches];
  if (sortBy === "newest") {
    return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  if (sortBy === "oldest") {
    return list.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }
  return list.sort((a, b) => a.name.localeCompare(b.name, "en"));
}

export function formatRoboflowBatchTitle(createdAt: string): string {
  const date = new Date(createdAt);
  const datePart = date.toLocaleString("en-US", {
    month: "2-digit",
    day: "2-digit",
    year: "2-digit",
  });
  const timePart = date.toLocaleString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
  return `Uploaded on ${datePart} at ${timePart}`;
}

export function getBatchAnnotationStats(
  projectSlug: string,
  batchId: string,
  images?: ProjectImage[],
): BatchAnnotationStats {
  const batchImages = images ?? getBatchImages(projectSlug, batchId);
  const total = batchImages.length;
  const annotated = batchImages.filter((img) => img.annotated).length;
  return {
    total,
    annotated,
    unannotated: total - annotated,
    rejected: 0,
    approved: 0,
  };
}

export function pct(count: number, total: number): number {
  if (total <= 0) return 0;
  return (count / total) * 100;
}

export function getLabelerName(): string {
  if (typeof localStorage === "undefined") return "You";
  return localStorage.getItem("username") ?? "You";
}

const SORT_OPTIONS: { value: SortOption; label: string }[] = [
  { value: "newest", label: "Newest" },
  { value: "oldest", label: "Oldest" },
  { value: "name", label: "Name" },
];

export function M3SortSelect({
  value,
  onChange,
  "aria-label": ariaLabel = "Sort batches",
  className,
}: {
  value: SortOption;
  onChange: (value: SortOption) => void;
  "aria-label"?: string;
  className?: string;
}) {
  return (
    <Select value={value} onValueChange={(next) => onChange(next as SortOption)}>
      <SelectTrigger
        size="sm"
        aria-label={ariaLabel}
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
        {SORT_OPTIONS.map((opt) => (
          <SelectItem
            key={opt.value}
            value={opt.value}
            className={cn(
              "cursor-pointer rounded-[var(--radius-sm)] py-2 pl-2 pr-8 text-sm",
              "focus:bg-[var(--state-hover)] focus:text-foreground",
            )}
          >
            {opt.label}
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
  className,
}: {
  projectSlug: string;
  batchId: string;
  showInfo?: boolean;
  className?: string;
}) {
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
        {total} {total === 1 ? "Image" : "Images"}
      </p>
      <div className="m3-progress-legend">
        <span className="m3-progress-legend-dot m3-progress-legend-dot--annotated" />
        <span className="font-mono text-xs text-muted-foreground">{annotated} Annotated</span>
      </div>
      <div className="m3-progress-legend">
        <span className="m3-progress-legend-dot m3-progress-legend-dot--unannotated" />
        <span className="font-mono text-xs text-muted-foreground">{unannotated} Unannotated</span>
      </div>
      {showInfo ? (
        <div className="absolute bottom-0 right-0">
          <Button
            type="button"
            variant="secondary"
            size="icon-xs"
            className="size-5 rounded-[var(--radius-xs)] shadow-none"
            aria-label="Batch info"
            onClick={(e) => {
              e.stopPropagation();
              notifyComingSoon("Batch info");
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
  return (
    <div className="absolute right-2 top-2">
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        className="size-5 rounded-full text-muted-foreground shadow-none"
        aria-label={`${label} help`}
        onClick={() => notifyComingSoon(`${label} help`)}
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
        "group flex cursor-pointer flex-row items-center justify-center gap-2 rounded-t-[var(--radius-sm)] border-b-2 px-3 py-2 text-sm font-medium transition-colors",
        active
          ? "border-primary text-primary"
          : "border-transparent text-muted-foreground hover:border-primary/40 hover:text-foreground",
      )}
      onClick={onClick}
    >
      <span className="truncate whitespace-nowrap">{label}</span>
      <span
        className={cn(
          pe.filterChip,
          "hidden rounded-[var(--radius-full)] px-2 py-0.5 font-mono text-[10px] sm:inline-flex",
          active ? pe.filterChipActive : "group-hover:border-primary/30 group-hover:text-foreground",
        )}
      >
        {count}
      </span>
    </button>
  );
}
