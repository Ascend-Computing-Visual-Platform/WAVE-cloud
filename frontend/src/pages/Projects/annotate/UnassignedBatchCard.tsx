import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ShellListMenuItem } from "@/components/shell/ShellListMenuItem";
import { ShellMenuDivider } from "@/components/shell/ShellMenuPanel";
import { AnnotateJobCardShell } from "./AnnotateJobCardShell";
import { AnnotateJobOverflowMenu } from "./AnnotateJobOverflowMenu";
import { closeAnnotateJobMenuThen } from "./annotateJobMenuUtils";
import { DeleteBatchDialog } from "./DeleteBatchDialog";
import { RenameJobDialog } from "./RenameJobDialog";
import { getBatchDisplayTitle } from "./annotateBoardUtils";
import { deleteProjectBatch, renameBatchDisplayName, type ProjectBatch } from "../shared/projectDatasetStore";

export function UnassignedBatchCard({
  batch,
  projectSlug,
  onOpen,
}: {
  batch: ProjectBatch;
  projectSlug: string;
  onOpen: () => void;
}) {
  const { t } = useTranslation("projects");
  const [menuOpen, setMenuOpen] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const imageCount = batch.imageIds.length;
  const title = getBatchDisplayTitle(batch);

  return (
    <>
      <AnnotateJobCardShell
        className="m3-unassigned-batch-card"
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
              label={t("annotateBoard.viewBatch")}
              onClick={() => closeAnnotateJobMenuThen(setMenuOpen, onOpen)}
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
          <div className="flex shrink-0 items-center justify-end px-1 pb-1">
            <Button
              type="button"
              variant="ghost"
              size="xs"
              className="gap-1 rounded-[var(--radius-full)] text-primary shadow-none hover:bg-primary/10"
              onClick={(e) => {
                e.stopPropagation();
                onOpen();
              }}
            >
              <span className="text-xs">{t("annotateBoard.annotateImages")}</span>
              <i className="far fa-arrow-right text-[10px]" aria-hidden />
            </Button>
          </div>
        }
      >
        <div className="text-xs font-medium text-foreground">
          {t("annotateBoard.unassignedImages", { count: imageCount })}
        </div>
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
