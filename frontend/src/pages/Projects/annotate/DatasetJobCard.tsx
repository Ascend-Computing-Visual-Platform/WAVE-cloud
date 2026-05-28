import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ShellListMenuItem } from "@/components/shell/ShellListMenuItem";
import { ShellMenuDivider, ShellMenuPanel } from "@/components/shell/ShellMenuPanel";
import { rowMenuPanelClass } from "@/components/shell/rowMenuPanelClass";
import { cn } from "@/lib/utils";
import { notifyComingSoon } from "@/lib/uiFeedback";
import { RenameJobDialog } from "./RenameJobDialog";
import {
  formatDatasetJobChangesSummary,
  getDatasetJobDisplayTitle,
} from "./annotateBoardUtils";
import {
  getProjectImage,
  renameDatasetJobDisplayName,
  type DatasetJob,
} from "../shared/projectDatasetStore";

export function DatasetJobCard({
  job,
  projectSlug,
  onOpen,
}: {
  job: DatasetJob;
  projectSlug: string;
  onOpen: () => void;
}) {
  const { t } = useTranslation("projects");
  const [renameOpen, setRenameOpen] = useState(false);
  const title = getDatasetJobDisplayTitle(job);
  const imageCount = job.imageIds.length;
  const changesSummary = formatDatasetJobChangesSummary(
    job.changes,
    (imageId) => getProjectImage(projectSlug, imageId)?.name,
  );

  return (
    <>
      <div
        className="m3-dataset-job-card cursor-pointer"
        aria-label={title}
        onClick={onOpen}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") onOpen();
        }}
        role="button"
        tabIndex={0}
      >
        <div className="flex flex-col gap-2 p-3">
          <div className="flex items-start justify-between gap-2">
            <span className="block min-w-0 truncate text-sm font-normal leading-normal text-foreground">
              {title}
            </span>
            <div className="flex flex-row gap-1">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    className="rounded-full shadow-none hover:border-[var(--outline-variant)] hover:bg-[var(--state-hover)]"
                    aria-label={t("annotateBoard.openMenu")}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <i className="fa-fw fal fa-ellipsis-v text-muted-foreground" aria-hidden />
                  </Button>
                </DropdownMenuTrigger>
                <ShellMenuPanel
                  anchor="bottom end"
                  variant="compact"
                  className={cn(rowMenuPanelClass, "!min-w-[10rem] !gap-0")}
                >
                  <ShellListMenuItem
                    icon="fa-images"
                    label={t("annotateBoard.viewInDataset")}
                    onClick={onOpen}
                  />
                  <ShellListMenuItem
                    icon="fa-pen-to-square"
                    label={t("annotateBoard.renameJob")}
                    onClick={() => setRenameOpen(true)}
                  />
                  <ShellMenuDivider />
                  <ShellListMenuItem
                    icon="fa-trash-alt"
                    label={t("annotateBoard.removeJob")}
                    danger
                    onClick={() => notifyComingSoon(t("annotateBoard.removeJob"))}
                  />
                </ShellMenuPanel>
              </DropdownMenu>
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <div className="flex flex-row items-center gap-1 text-xs text-muted-foreground">
              <span className="font-medium text-foreground">{t("annotateBoard.labeler")}</span>
              <span>{job.labeler}</span>
            </div>
            {changesSummary ? (
              <p className="truncate text-xs text-muted-foreground" title={changesSummary}>
                {changesSummary}
              </p>
            ) : null}
          </div>

          <div className="relative">
            <p className="text-xs font-semibold text-foreground">
              {t("annotateBoard.imageCount", { count: imageCount })}
            </p>
            <div className="absolute bottom-0 right-0">
              <Button
                type="button"
                variant="secondary"
                size="icon-xs"
                className="size-5 rounded-[var(--radius-xs)] bg-[var(--surface-container-high)] shadow-none hover:bg-[var(--surface-container-highest)]"
                aria-label={t("annotateBoard.jobInfo")}
                onClick={(e) => {
                  e.stopPropagation();
                  notifyComingSoon(t("annotateBoard.jobInfo"));
                }}
              >
                <i className="fa-regular fa-info text-[10px]" aria-hidden />
              </Button>
            </div>
          </div>
        </div>
      </div>

      <RenameJobDialog
        open={renameOpen}
        onOpenChange={setRenameOpen}
        currentName={title}
        onSubmit={(newName) => renameDatasetJobDisplayName(projectSlug, job.id, newName)}
      />
    </>
  );
}
