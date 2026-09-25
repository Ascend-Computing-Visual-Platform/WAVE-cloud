import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { apiErrorMessage } from "@/api/client";
import { Button } from "@/components/ui/button";
import { EmptyStateHero } from "@/components/ui/empty-state";
import { cn } from "@/lib/utils";
import { autoAnnotateBatch } from "./autoAnnotateBatch";
import { BatchImagePreviewLightbox } from "./BatchImagePreviewLightbox";
import { BatchTeamAssignmentPanel } from "./BatchTeamAssignmentPanel";
import { RenameJobDialog } from "./RenameJobDialog";
import { getBatchDisplayTitle } from "./annotateBoardUtils";
import {
  getBatchImages,
  getProjectBatch,
  removeImageFromBatch,
  renameBatchDisplayName,
} from "../shared/projectDatasetStore";
import { useProjectDataset } from "../shared/useProjectDataset";
import { pe } from "../shared/projectM3Classes";

function LabelOption({
  icon,
  title,
  description,
  selected,
  disabled,
  onClick,
  trailing,
  badge,
}: {
  icon: string;
  title: string;
  description: string;
  selected?: boolean;
  disabled?: boolean;
  onClick: () => void;
  trailing?: React.ReactNode;
  badge?: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={selected}
      className={cn("m3-label-option group", selected && "m3-label-option--selected")}
    >
      <div className="m3-label-option-icon" aria-hidden>
        <i className={cn("far", icon)} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <h3 className="m3-label-option-title">{title}</h3>
          {trailing}
        </div>
        <p className="m3-label-option-description">{description}</p>
        {badge ? <div className="pt-2">{badge}</div> : null}
      </div>
    </button>
  );
}

export function BatchDetailView({
  projectSlug,
  batchId,
  onBack,
  onLabelMyself,
  onUploadMore,
}: {
  projectSlug: string;
  batchId: string;
  onBack: () => void;
  onLabelMyself: (batchId: string) => void;
  onUploadMore: () => void;
}) {
  const { t } = useTranslation("projects");
  useProjectDataset(projectSlug);
  const batch = getProjectBatch(projectSlug, batchId);
  const images = getBatchImages(projectSlug, batchId);
  const [labelMode, setLabelMode] = useState<"auto" | "self" | "team">("auto");
  const [previewImageId, setPreviewImageId] = useState<string | null>(null);
  const [renameOpen, setRenameOpen] = useState(false);
  const [autoLabeling, setAutoLabeling] = useState(false);

  const previewImage = previewImageId ? images.find((img) => img.id === previewImageId) : null;

  function handleDeleteImage(imageId: string) {
    if (removeImageFromBatch(projectSlug, batchId, imageId)) {
      toast.success(t("annotateBoard.imageRemoved"));
      setPreviewImageId((current) => (current === imageId ? null : current));
    }
  }

  async function handleAutoAnnotate() {
    setLabelMode("auto");
    if (autoLabeling) return;
    if (images.length === 0) {
      toast.info(t("annotateBoard.noImagesInBatch"));
      return;
    }

    setAutoLabeling(true);
    const toastId = toast.loading(t("annotateBoard.autoLabelRunning"));
    try {
      const result = await autoAnnotateBatch(projectSlug, batchId);

      if (result.totalShapes > 0) {
        // 自动标注结果进入「待审核」，需人工确认后才纳入数据集。
        toast.success(
          t("annotateBoard.autoLabelNeedsReview", {
            images: result.labeledImages,
            shapes: result.totalShapes,
            unannotated: result.unannotatedImages,
          }),
          { id: toastId },
        );
      } else {
        toast.info(t("annotateBoard.autoLabelEmpty"), { id: toastId });
      }
    } catch (err) {
      toast.error(apiErrorMessage(err, t("annotateBoard.autoLabelFailed")), { id: toastId });
    } finally {
      setAutoLabeling(false);
    }
  }

  if (!batch) {
    return (
      <div className="flex flex-1 items-center justify-center p-8 text-sm text-muted-foreground">
        {t("annotateBoard.batchNotFound")}
      </div>
    );
  }

  const uploadedLabel = getBatchDisplayTitle(batch);

  return (
    <div className="m3-batch-detail flex min-h-0 flex-1 flex-col overflow-hidden bg-[var(--surface-container-lowest,var(--background))]">
      <header
        className="m3-batch-detail-header flex shrink-0 items-center justify-between gap-3 bg-[var(--surface-container-low)] px-4 py-3 md:px-6"
      >
        <div className="flex min-w-0 flex-1 items-center gap-2 md:gap-3">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="size-10 shrink-0 rounded-full shadow-none"
            onClick={onBack}
            aria-label={t("annotateBoard.back")}
          >
            <i className="far fa-arrow-left text-base" aria-hidden />
          </Button>
          <div className="min-w-0 flex-1">
            <p className={cn(pe.label, "truncate")} title={t("annotateBoard.breadcrumb")}>
              {t("annotateBoard.breadcrumb")}
            </p>
            <h1 className={cn(pe.titleMd, "truncate")} title={uploadedLabel}>
              {uploadedLabel}
            </h1>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
          <Button
            type="button"
            variant="secondary"
            size="toolbar"
            className="gap-2"
            onClick={onUploadMore}
          >
            <i className="far fa-cloud-arrow-up text-sm" aria-hidden />
            <span className="hidden sm:inline">{t("annotateBoard.uploadMore")}</span>
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="toolbar"
            className="gap-2"
            onClick={() => setRenameOpen(true)}
          >
            <i className="far fa-pen-to-square text-sm" aria-hidden />
            <span className="hidden sm:inline">{t("annotateBoard.rename")}</span>
          </Button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden md:flex-row">
        <section className="m3-batch-detail-gallery min-h-0 min-w-0 flex-1 overflow-y-auto p-4 md:p-6">
          <div className="grid max-w-full grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-4">
            {images.map((img) => (
              <article
                key={img.id}
                className="m3-batch-image-tile group flex flex-col items-center gap-2 text-center"
              >
                <div className="m3-batch-image-tile-media relative w-full max-w-[9rem]">
                  <button
                    type="button"
                    className="m3-batch-image-tile-preview block w-full overflow-hidden rounded-[var(--radius-md)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:ring-offset-2"
                    aria-label={t("annotateBoard.previewImage", { name: img.name })}
                    onClick={() => setPreviewImageId(img.id)}
                  >
                    <div
                      className="aspect-[3/2] w-full bg-cover bg-center"
                      style={{ backgroundImage: `url("${img.previewUrl}")` }}
                    />
                  </button>
                  <button
                    type="button"
                    className="m3-batch-image-tile-delete absolute right-1 top-1 z-10 flex size-8 cursor-pointer items-center justify-center rounded-full border-0 bg-[var(--error-container,var(--destructive))] text-[var(--on-error-container,white)] opacity-0 shadow-none transition-opacity hover:opacity-100 group-hover:opacity-100 group-focus-within:opacity-100"
                    title={t("preview.deleteImage")}
                    aria-label={t("annotateBoard.deleteImage", { name: img.name })}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteImage(img.id);
                    }}
                  >
                    <i className="fas fa-trash text-xs" aria-hidden />
                  </button>
                </div>
                <span
                  className="w-full max-w-[9rem] truncate font-mono text-[11px] leading-tight text-muted-foreground"
                  title={img.name}
                >
                  {img.name}
                </span>
              </article>
            ))}
          </div>
          {images.length === 0 ? (
            <EmptyStateHero
              icon="far fa-image"
              title={t("annotateBoard.noImagesInBatch")}
              className="py-12"
            />
          ) : null}
        </section>

        <aside
          className={cn(
            "m3-batch-detail-aside flex w-full shrink-0 flex-col gap-4 overflow-y-auto border-t p-4 md:w-[min(100%,400px)] md:border-t-0 md:border-l md:p-6",
            pe.outline,
            "bg-[var(--surface-container-low)]",
          )}
        >
          {labelMode === "team" ? (
            <BatchTeamAssignmentPanel
              projectSlug={projectSlug}
              batchId={batchId}
              totalImages={images.length}
              onBack={() => setLabelMode("auto")}
              onAssigned={() => {
                setLabelMode("auto");
                onBack();
              }}
            />
          ) : (
            <>
              <div>
                <h2 className={pe.titleSm}>{t("annotateBoard.howToLabel")}</h2>
                <p className={cn(pe.body, "mt-1")}>{t("annotateBoard.howToLabelDesc")}</p>
              </div>
              <div className="flex flex-col gap-2">
                <LabelOption
                  icon="fa-bolt"
                  title={t("annotateBoard.autoLabelTitle")}
                  description={t("annotateBoard.autoLabelDesc")}
                  selected={labelMode === "auto"}
                  disabled={autoLabeling}
                  onClick={() => {
                    void handleAutoAnnotate();
                  }}
                  trailing={
                    <span className="m3-label-option-trailing-icon" aria-hidden>
                      {autoLabeling ? (
                        <i className="fas fa-circle-notch fa-spin text-xs" />
                      ) : (
                        <i className="far fa-coins text-xs" />
                      )}
                    </span>
                  }
                  badge={
                    <span className="m3-assist-chip">
                      <i className="fas fa-wand-magic text-xs" aria-hidden />
                      <span>{t("annotateBoard.trySam3")}</span>
                    </span>
                  }
                />
                <LabelOption
                  icon="fa-user"
                  title={t("annotateBoard.labelMyselfTitle")}
                  description={t("annotateBoard.labelMyselfDesc")}
                  selected={labelMode === "self"}
                  onClick={() => {
                    setLabelMode("self");
                    onLabelMyself(batchId);
                  }}
                />
                <LabelOption
                  icon="fa-users"
                  title={t("annotateBoard.labelWithTeamTitle")}
                  description={t("annotateBoard.labelWithTeamDesc")}
                  selected={false}
                  onClick={() => {
                    setLabelMode("team");
                  }}
                  trailing={<i className="far fa-chevron-right text-muted-foreground" aria-hidden />}
                />
              </div>
            </>
          )}
        </aside>
      </div>

      {previewImage ? (
        <BatchImagePreviewLightbox
          image={previewImage}
          onClose={() => setPreviewImageId(null)}
          onDelete={() => handleDeleteImage(previewImage.id)}
        />
      ) : null}

      <RenameJobDialog
        open={renameOpen}
        onOpenChange={setRenameOpen}
        currentName={uploadedLabel}
        onSubmit={(newName) => renameBatchDisplayName(projectSlug, batchId, newName)}
      />
    </div>
  );
}
