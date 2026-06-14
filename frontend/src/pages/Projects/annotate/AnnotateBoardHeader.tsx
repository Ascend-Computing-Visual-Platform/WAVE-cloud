import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { pe } from "../shared/projectM3Classes";
import { LockChip, M3SortSelect } from "./AnnotateBoardUi";
import type { SortOption } from "./annotateBoardUtils";

export function AnnotateBoardHeader({
  sortBy,
  onSortChange,
  onTrainModel,
}: {
  sortBy: SortOption;
  onSortChange: (value: SortOption) => void;
  onTrainModel?: () => void;
}) {
  const { t } = useTranslation("projects");
  return (
    <header className={cn(pe.pageHeader, "justify-between")}>
      <div className="flex items-center gap-3">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface-container-high)] text-primary">
          <i className="far fa-object-group" aria-hidden />
        </div>
        <h1 className={pe.titleMd}>{t("annotateBoard.title")}</h1>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {onTrainModel ? (
          <Button
            type="button"
            size="toolbar"
            className="gap-2"
            onClick={onTrainModel}
          >
            <i className="far fa-bolt text-sm" aria-hidden />
            <span className="whitespace-nowrap">{t("datasetPage.trainModel")}</span>
          </Button>
        ) : null}
        <M3SortSelect
          value={sortBy}
          onChange={onSortChange}
          prefix={<span className="text-muted-foreground">{t("annotateBoard.sortBy")}</span>}
        />
        <Button
          type="button"
          variant="secondary"
          size="toolbar"
          disabled
          className="gap-2 opacity-70"
        >
          <i className="far fa-clipboard-check text-sm" aria-hidden />
          <span className="whitespace-nowrap">{t("annotateBoard.enableReviewMode")}</span>
          <LockChip />
        </Button>
      </div>
    </header>
  );
}
