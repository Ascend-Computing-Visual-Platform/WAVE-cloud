import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { ShellListMenuItem } from "@/components/shell/ShellListMenuItem";
import { ShellMenuDivider } from "@/components/shell/ShellMenuPanel";
import { AnnotateJobCardShell } from "./AnnotateJobCardShell";
import {
  AnnotateJobOverflowMenu,
} from "./AnnotateJobOverflowMenu";
import { closeAnnotateJobMenuThen } from "./annotateJobMenuUtils";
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
  onViewJobDetail,
}: {
  job: DatasetJob;
  projectSlug: string;
  onOpen: () => void;
  onViewJobDetail: () => void;
}) {
  const { t } = useTranslation("projects");
  const [menuOpen, setMenuOpen] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  const title = getDatasetJobDisplayTitle(job, projectSlug);
  const imageCount = job.imageIds.length;
  const changesSummary = formatDatasetJobChangesSummary(
    job.changes,
    (imageId) => getProjectImage(projectSlug, imageId)?.name,
  );

  return (
    <>
      <AnnotateJobCardShell
        className="m3-dataset-job-card"
        title={title}
        onActivate={onOpen}
        menu={
          <AnnotateJobOverflowMenu
            menuOpen={menuOpen}
            onMenuOpenChange={setMenuOpen}
            menuAriaLabel={t("annotateBoard.openMenu")}
          >
            <ShellListMenuItem
              icon="fa-images"
              label={t("annotateBoard.viewInDataset")}
              onClick={() => closeAnnotateJobMenuThen(setMenuOpen, onOpen)}
            />
            <ShellListMenuItem
              icon="fa-pen-to-square"
              label={t("annotateBoard.renameJob")}
              onClick={() => closeAnnotateJobMenuThen(setMenuOpen, () => setRenameOpen(true))}
            />
            <ShellMenuDivider />
            <ShellListMenuItem
              icon="fa-trash-alt"
              label={t("annotateBoard.removeJob")}
              danger
              onClick={() =>
                closeAnnotateJobMenuThen(setMenuOpen, () =>
                  toast.info(`${t("annotateBoard.removeJob")} - 功能开发中`),
                )
              }
            />
          </AnnotateJobOverflowMenu>
        }
      >
        <div className="flex min-w-0 w-full max-w-full flex-col gap-1">
          <div className="flex min-w-0 w-full max-w-full flex-row items-center gap-1 text-xs text-muted-foreground">
            <span className="shrink-0 font-medium text-foreground">{t("annotateBoard.labeler")}</span>
            <span className="min-w-0 flex-1 truncate">{job.labeler}</span>
          </div>
          {changesSummary ? (
            <p
              className="min-w-0 w-full max-w-full truncate text-xs text-muted-foreground"
              title={changesSummary}
            >
              {changesSummary}
            </p>
          ) : null}
        </div>
        <div className="flex min-w-0 w-full max-w-full items-center justify-between gap-2">
          <p className="min-w-0 flex-1 truncate text-xs font-semibold text-foreground">
            {t("annotateBoard.imageCount", { count: imageCount })}
          </p>
          <button
            type="button"
            className="inline-flex size-5 shrink-0 items-center justify-center rounded-[var(--radius-xs)] bg-[var(--surface-container-high)] text-foreground shadow-none transition-colors hover:bg-[var(--surface-container-highest)]"
            aria-label={t("annotateBoard.jobInfo")}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              e.preventDefault();
              onViewJobDetail();
            }}
          >
            <i className="fa-regular fa-info text-[10px]" aria-hidden />
          </button>
        </div>
      </AnnotateJobCardShell>

      <RenameJobDialog
        open={renameOpen}
        onOpenChange={setRenameOpen}
        currentName={title}
        onSubmit={(newName) => renameDatasetJobDisplayName(projectSlug, job.id, newName)}
      />
    </>
  );
}
