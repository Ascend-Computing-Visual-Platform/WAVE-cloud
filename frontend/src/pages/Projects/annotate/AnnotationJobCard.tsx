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
import { AnnotationJobProgressBar } from "./AnnotateBoardUi";
import { getBatchDisplayTitle, getLabelerName } from "./annotateBoardUtils";
import { renameBatchDisplayName, type ProjectBatch } from "../shared/projectDatasetStore";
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
  const [renameOpen, setRenameOpen] = useState(false);
  const title = getBatchDisplayTitle(batch);
  const labeler = batch.labeler ?? getLabelerName();

  return (
    <>
      <div
        className={cn(
          pe.card,
          "cursor-pointer transition-colors hover:border-primary/30 hover:bg-[var(--state-hover)]",
        )}
        aria-label={title}
        onClick={onViewBatch}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") onViewBatch();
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
                    className="rounded-full shadow-none"
                    aria-label={t("annotateBoard.openMenu")}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <i className="fa-fw far fa-ellipsis-v text-muted-foreground" aria-hidden />
                  </Button>
                </DropdownMenuTrigger>
                <ShellMenuPanel
                  anchor="bottom end"
                  variant="compact"
                  className={cn(rowMenuPanelClass, "!min-w-[10rem] !gap-0")}
                >
                  <ShellListMenuItem
                    icon="fa-images"
                    label={t("annotateBoard.viewBatch")}
                    onClick={onViewBatch}
                  />
                  <ShellListMenuItem
                    icon="fa-pen-to-square"
                    label={t("annotateBoard.renameBatch")}
                    onClick={() => setRenameOpen(true)}
                  />
                  <ShellMenuDivider />
                  <ShellListMenuItem
                    icon="fa-trash-alt"
                    label={t("annotateBoard.deleteBatch")}
                    danger
                    onClick={() => notifyComingSoon(t("annotateBoard.deleteBatch"))}
                  />
                </ShellMenuPanel>
              </DropdownMenu>
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <div className="flex flex-row items-center gap-1 text-xs text-muted-foreground">
              <span className="font-medium text-foreground">{t("annotateBoard.labeler")}</span>
              <span>{labeler}</span>
            </div>
          </div>

          <AnnotationJobProgressBar projectSlug={projectSlug} batchId={batch.id} showInfo />
        </div>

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
      </div>

      <RenameJobDialog
        open={renameOpen}
        onOpenChange={setRenameOpen}
        currentName={title}
        onSubmit={(newName) => renameBatchDisplayName(projectSlug, batch.id, newName)}
      />
    </>
  );
}
