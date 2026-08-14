import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ScrollAreaFill } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { emptyStateClass } from "@/lib/m3Classes";
import {
  deleteWorkflowVersion,
  formatDraftSavedDetail,
  formatDraftSavedTitle,
  getWorkflowVersions,
  hydrateWorkflowVersions,
  WORKFLOW_HISTORY_VISIBLE_LIMIT,
  type WorkflowVersionEntry,
} from "./workflowVersionHistory";

type TabId = "versions";

export function WorkflowHistoryPanel({
  workflowUrl,
  onClose,
  onRestore,
  className,
}: {
  workflowUrl: string;
  onClose: () => void;
  onRestore: (entry: WorkflowVersionEntry) => void;
  className?: string;
}) {
  const { t } = useTranslation("workflows");
  const { t: tc } = useTranslation("common");
  const [tab, setTab] = useState<TabId>("versions");
  const [versionTick, setVersionTick] = useState(0);

  // Hydrate workflow versions from backend on mount
  useEffect(() => {
    void hydrateWorkflowVersions(workflowUrl).then(() => {
      setVersionTick((n) => n + 1);
    });
  }, [workflowUrl]);

  const allVersions = useMemo(
    () => getWorkflowVersions(workflowUrl),
    // versionTick invalidates after local version delete/save
    // eslint-disable-next-line react-hooks/exhaustive-deps -- versionTick is intentional
    [workflowUrl, versionTick],
  );
  const visibleVersions = allVersions.slice(0, WORKFLOW_HISTORY_VISIBLE_LIMIT);
  const hiddenCount = Math.max(0, allVersions.length - WORKFLOW_HISTORY_VISIBLE_LIMIT);

  const refresh = () => setVersionTick((n) => n + 1);

  const handleDelete = (id: string) => {
    deleteWorkflowVersion(workflowUrl, id);
    refresh();
  };

  return (
    <div
      className={cn(
        "absolute bottom-4 right-4 top-[84px] z-50 flex w-[400px] flex-col rounded-xl border border-border bg-card shadow-none",
        className,
      )}
      role="dialog"
      aria-label={t("workflowHistory")}
    >
      <div className="flex items-center justify-between px-4 py-3">
        <h3 className="flex items-center text-lg font-semibold text-foreground">
          {t("history")}
          <button
            type="button"
            className="ml-2 cursor-pointer"
            onClick={() => toast.info(`${t("upgradePlan")} - 功能开发中`)}
          >
            <Chip
              color="muted"
              className="gap-1 bg-amber-500/15 text-amber-800 ring-amber-500/30 dark:text-amber-200"
            >
              <i className="fas fa-lock text-[10px]" aria-hidden />
              {tc("upgrade")}
            </Chip>
          </button>
        </h3>
        <button
          type="button"
          className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          aria-label={t("closeHistory")}
          onClick={onClose}
        >
          <i className="fas fa-times text-base" aria-hidden />
        </button>
      </div>

      <div
        className="flex px-4"
        role="tablist"
        aria-orientation="horizontal"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === "versions"}
          className={cn(
            "flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium transition-colors",
            tab === "versions"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground",
          )}
          onClick={() => setTab("versions")}
        >
          <i className="far fa-history text-xs" aria-hidden />
          {t("versions")}
        </button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {tab === "versions" ? (
          <ScrollAreaFill className="flex min-h-0 flex-1 flex-col" role="tabpanel">
            <div className="flex flex-col p-4">
            {visibleVersions.length === 0 ? (
              <div className={emptyStateClass}>
                <p className="text-sm text-muted-foreground">{t("noSavedVersions")}</p>
              </div>
            ) : (
              <div className="space-y-2">
                {visibleVersions.map((entry) => (
                  <VersionRow
                    key={entry.id}
                    entry={entry}
                    onRestore={() => onRestore(entry)}
                    onDelete={() => handleDelete(entry.id)}
                  />
                ))}
              </div>
            )}

            <div className="mt-4 w-full">
              <div className="flex flex-col items-center gap-3 rounded-xl border border-border bg-muted/30 p-4 text-center">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                  <i className="far fa-history" aria-hidden />
                </div>
                <div className="flex flex-col gap-1">
                  <span className="font-semibold text-foreground">
                    {t("upgradeForFullHistory")}
                  </span>
                  <p className="text-sm text-muted-foreground">
                    {t("upgradePlanHistoryHint")}
                    {hiddenCount > 0
                      ? ` ${t("upgradeHiddenCount", { count: hiddenCount })}`
                      : ` ${t("upgradeOlderSavesHidden")}`}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {t("upgradeFeaturesHint")}{" "}
                    <a
                      href="https://docs.roboflow.com/workflows/manage-workflow-versions"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary underline-offset-2 hover:underline"
                    >
                      {tc("learnMore")}
                    </a>
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  className="gap-1.5"
                  onClick={() => toast.info(`${t("upgradePlan")} - 功能开发中`)}
                >
                  <i className="far fa-arrow-up text-xs" aria-hidden />
                  {tc("upgrade")}
                </Button>
              </div>
            </div>
            </div>
          </ScrollAreaFill>
        ) : null}
      </div>
    </div>
  );
}

function VersionRow({
  entry,
  onRestore,
  onDelete,
}: {
  entry: WorkflowVersionEntry;
  onRestore: () => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation("workflows");
  const { t: tc } = useTranslation("common");

  return (
    <div className="flex items-center justify-between rounded-lg border border-border p-3">
      <div className="min-w-0 pr-2">
        <p className="text-sm font-semibold text-foreground">
          {entry.label || formatDraftSavedTitle(entry.savedAt)}
        </p>
        <p className="text-xs text-foreground/80">
          {formatDraftSavedDetail(entry.savedAt)}
        </p>
        <p className="text-xs italic text-muted-foreground">
          {t("savedBy", { name: entry.savedBy })}
        </p>
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            className="shrink-0 rounded-full"
            aria-label={t("versionActions")}
          >
            <i className="fas fa-ellipsis-v text-muted-foreground" aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-36">
          <DropdownMenuItem onClick={onRestore}>{t("restoreThisVersion")}</DropdownMenuItem>
          <DropdownMenuItem
            variant="destructive"
            onClick={onDelete}
          >
            {tc("delete")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
