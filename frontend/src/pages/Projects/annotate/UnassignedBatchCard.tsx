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
import { getBatchDisplayTitle } from "./annotateBoardUtils";
import { renameBatchDisplayName, type ProjectBatch } from "../shared/projectDatasetStore";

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
  const [renameOpen, setRenameOpen] = useState(false);
  const imageCount = batch.imageIds.length;
  const title = getBatchDisplayTitle(batch);

  return (
    <>
      <div
        className="m3-unassigned-batch-card cursor-pointer"
        aria-label={title}
        onClick={onOpen}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") onOpen();
        }}
        role="button"
        tabIndex={0}
      >
        <div className="flex flex-col gap-1 p-3" title={title}>
          <div className="flex flex-row items-center justify-between gap-2">
            <span className="min-w-0 truncate text-sm font-normal leading-snug text-foreground">
              {title}
            </span>
            <div className="flex shrink-0 flex-row gap-1">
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
                  <ShellListMenuItem icon="fa-images" label={t("annotateBoard.viewBatch")} onClick={onOpen} />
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
          <div className="text-xs font-medium text-foreground">
            {t("annotateBoard.unassignedImages", { count: imageCount })}
          </div>
        </div>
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
