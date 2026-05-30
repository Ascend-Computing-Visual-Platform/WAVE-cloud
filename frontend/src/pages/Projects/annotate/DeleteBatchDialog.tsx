import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { RoboflowConfirmDialog } from "../shared/RoboflowConfirmDialog";
import { buildBatchTimelineEvents } from "./annotateBoardUtils";
import { AnnotationJobTimelineSection } from "./AnnotationJobTimelineView";

export function DeleteBatchDialog({
  open,
  onOpenChange,
  batchTitle,
  projectSlug,
  batchId,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  batchTitle: string;
  projectSlug: string;
  batchId: string;
  onConfirm: () => void;
}) {
  const { t } = useTranslation("projects");
  const { t: tc } = useTranslation("common");

  const timelineEvents = useMemo(
    () => (open ? buildBatchTimelineEvents(projectSlug, batchId) : []),
    [batchId, open, projectSlug],
  );

  return (
    <RoboflowConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t("annotateBoard.deleteBatchDialog.title")}
      icon="far fa-trash-alt"
      iconClassName="text-destructive"
      cancelLabel={tc("cancel")}
      confirmLabel={t("annotateBoard.deleteBatchDialog.confirm")}
      onConfirm={onConfirm}
    >
      <div className="flex flex-col gap-4">
        <p className="text-sm leading-relaxed text-muted-foreground">
          {t("annotateBoard.deleteBatchDialog.description", { name: batchTitle })}
        </p>
        {timelineEvents.length > 0 ? (
          <AnnotationJobTimelineSection
            title={t("annotateBoard.jobDetail.timeline")}
            events={timelineEvents}
            className="border-t border-[var(--outline-variant)] pt-2"
          />
        ) : null}
      </div>
    </RoboflowConfirmDialog>
  );
}
