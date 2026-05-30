import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ShellListMenuItem } from "@/components/shell/ShellListMenuItem";
import { ShellMenuDivider } from "@/components/shell/ShellMenuPanel";
import { cn } from "@/lib/utils";
import { AnnotateJobCardShell } from "./AnnotateJobCardShell";
import { AnnotateJobOverflowMenu } from "./AnnotateJobOverflowMenu";
import { closeAnnotateJobMenuThen } from "./annotateJobMenuUtils";
import { DeleteBatchDialog } from "./DeleteBatchDialog";
import { RenameJobDialog } from "./RenameJobDialog";
import { AnnotationJobProgressBar } from "./AnnotateBoardUi";
import { getBatchDisplayTitle, getLabelerName } from "./annotateBoardUtils";
import { deleteProjectBatch, renameBatchDisplayName, type ProjectBatch } from "../shared/projectDatasetStore";
import { pe } from "../shared/projectM3Classes";

export function AnnotationJobCard({
  batch,
  projectSlug,
  onStartAnnotating,
  onViewBatch,
}: {
  batch: ProjectBatch;
  projectSlug: string;
  onStartAnnotating: () => void;
  onViewBatch: () => void;
}) {
  const { t } = useTranslation("projects");
  const [menuOpen, setMenuOpen] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const title = getBatchDisplayTitle(batch);
  const labeler = batch.labeler ?? getLabelerName();

  return (
    <>
      <AnnotateJobCardShell
        className={cn(
          pe.card,
          "transition-colors hover:border-primary/30 hover:bg-[var(--state-hover)]",
        )}
        title={title}
        onActivate={onViewBatch}
        menu={
          <AnnotateJobOverflowMenu
            menuOpen={menuOpen}
            onMenuOpenChange={setMenuOpen}
            menuAriaLabel={t("annotateBoard.openMenu")}
            iconClassName="fa-fw far fa-ellipsis-v"
          >
            <ShellListMenuItem
              icon="fa-images"
              label={t("annotateBoard.viewBatch")}
              onClick={() => closeAnnotateJobMenuThen(setMenuOpen, onViewBatch)}
            />
            <ShellListMenuItem
              icon="fa-pen-to-square"
              label={t("annotateBoard.renameBatch")}
              onClick={() => closeAnnotateJobMenuThen(setMenuOpen, () => setRenameOpen(true))}
            />
            <ShellMenuDivider />
            <ShellListMenuItem
              icon="fa-trash-alt"
              label={t("annotateBoard.deleteBatch")}
              danger
              onClick={() => closeAnnotateJobMenuThen(setMenuOpen, () => setDeleteOpen(true))}
            />
          </AnnotateJobOverflowMenu>
        }
        footer={
          <div className="flex shrink-0 justify-end px-2 pb-2">
            <Button
              type="button"
              variant="ghost"
              size="xs"
              className="gap-1 rounded-[var(--radius-full)] text-primary shadow-none hover:bg-primary/10"
              onClick={(e) => {
                e.stopPropagation();
                onStartAnnotating();
              }}
            >
              <span className="text-xs">{t("annotateBoard.startAnnotating")}</span>
              <i className="far fa-arrow-right text-[10px]" aria-hidden />
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-1">
          <div className="flex flex-row items-center gap-1 text-xs text-muted-foreground">
            <span className="font-medium text-foreground">{t("annotateBoard.labeler")}</span>
            <span>{labeler}</span>
          </div>
        </div>
        <AnnotationJobProgressBar
          projectSlug={projectSlug}
          batchId={batch.id}
          showInfo
          onInfoClick={onViewBatch}
        />
      </AnnotateJobCardShell>

      <RenameJobDialog
        open={renameOpen}
        onOpenChange={setRenameOpen}
        currentName={title}
        onSubmit={(newName) => renameBatchDisplayName(projectSlug, batch.id, newName)}
      />

      <DeleteBatchDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        batchTitle={title}
        projectSlug={projectSlug}
        batchId={batch.id}
        onConfirm={() => {
          if (deleteProjectBatch(projectSlug, batch.id)) {
            toast.success(t("annotateBoard.deleteBatchDialog.success"));
          }
        }}
      />
    </>
  );
}
