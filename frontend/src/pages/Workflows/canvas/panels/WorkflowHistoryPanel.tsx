import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/Chip";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { notifyComingSoon } from "@/lib/uiFeedback";
import {
  deleteWorkflowVersion,
  formatDraftSavedDetail,
  formatDraftSavedTitle,
  getWorkflowVersions,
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
  const [tab, setTab] = useState<TabId>("versions");
  const [versionTick, setVersionTick] = useState(0);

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
      aria-label="Workflow history"
    >
      <div className="flex items-center justify-between px-4 py-3">
        <h3 className="flex items-center text-lg font-semibold text-foreground">
          History
          <button
            type="button"
            className="ml-2 cursor-pointer"
            onClick={() => notifyComingSoon("升级套餐")}
          >
            <Chip
              color="muted"
              className="gap-1 bg-amber-500/15 text-amber-800 ring-amber-500/30 dark:text-amber-200"
            >
              <i className="fas fa-lock text-[10px]" aria-hidden />
              Upgrade
            </Chip>
          </button>
        </h3>
        <button
          type="button"
          className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          aria-label="Close history"
          onClick={onClose}
        >
          <i className="fal fa-times text-base" aria-hidden />
        </button>
      </div>

      <div
        className="flex border-b border-border px-4"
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
          Versions
        </button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {tab === "versions" ? (
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-4" role="tabpanel">
            {visibleVersions.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No saved versions yet. Use Save to create a history entry.
              </p>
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
                    Upgrade for Full History
                  </span>
                  <p className="text-sm text-muted-foreground">
                    On this plan, only your three most recently saved versions appear in
                    history.
                    {hiddenCount > 0
                      ? ` ${hiddenCount} older save${hiddenCount === 1 ? "" : "s"} remain hidden until you upgrade.`
                      : " Older saves still exist but stay hidden until you upgrade."}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    Upgrade for full workflow version history, renaming, and publishing from
                    history.{" "}
                    <a
                      href="https://docs.roboflow.com/workflows/manage-workflow-versions"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary underline-offset-2 hover:underline"
                    >
                      Learn more
                    </a>
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  className="gap-1.5"
                  onClick={() => notifyComingSoon("升级套餐")}
                >
                  <i className="far fa-arrow-up text-xs" aria-hidden />
                  Upgrade
                </Button>
              </div>
            </div>
          </div>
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
  return (
    <div className="flex items-center justify-between rounded-lg border border-border p-3">
      <div className="min-w-0 pr-2">
        <p className="text-sm font-semibold text-foreground">
          {entry.label || formatDraftSavedTitle(entry.savedAt)}
        </p>
        <p className="text-xs text-foreground/80">
          {formatDraftSavedDetail(entry.savedAt)}
        </p>
        <p className="text-xs italic text-muted-foreground">Saved by {entry.savedBy}</p>
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            className="shrink-0 rounded-full"
            aria-label="Version actions"
          >
            <i className="fal fa-ellipsis-v text-muted-foreground" aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-36">
          <DropdownMenuItem onClick={onRestore}>Restore this version</DropdownMenuItem>
          <DropdownMenuItem
            variant="destructive"
            onClick={onDelete}
          >
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
