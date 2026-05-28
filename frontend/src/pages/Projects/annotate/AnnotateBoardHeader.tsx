import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { pe } from "../shared/projectM3Classes";
import { LockChip, M3SortSelect } from "./AnnotateBoardUi";
import type { SortOption } from "./annotateBoardUtils";

export function AnnotateBoardHeader({
  sortBy,
  onSortChange,
}: {
  sortBy: SortOption;
  onSortChange: (value: SortOption) => void;
}) {
  const { t } = useTranslation("projects");
  return (
    <header
      className={cn(
        "shrink-0 border-b px-4 py-4 md:px-6",
        pe.outline,
        "bg-card",
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface-container-high)] text-primary">
            <i className="far fa-object-group" aria-hidden />
          </div>
          <h1 className={pe.titleMd}>{t("annotateBoard.title")}</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled
            className="h-9 gap-2 rounded-[var(--radius-full)] px-4 opacity-70 shadow-none"
          >
            <i className="far fa-clipboard-check text-sm" aria-hidden />
            <span className="whitespace-nowrap">{t("annotateBoard.enableReviewMode")}</span>
            <LockChip />
          </Button>
        </div>
      </div>

      <div className="mt-4 flex items-center gap-2">
        <span className="text-sm text-muted-foreground">{t("annotateBoard.sortBy")}</span>
        <M3SortSelect value={sortBy} onChange={onSortChange} />
      </div>
    </header>
  );
}
