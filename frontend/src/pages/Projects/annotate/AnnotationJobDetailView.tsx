import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { BatchImagePreviewLightbox } from "./BatchImagePreviewLightbox";
import { AnnotationInstructionsSection } from "./AnnotationInstructionsSection";
import { ReassignJobDialog } from "./ReassignJobDialog";
import { RenameJobDialog } from "./RenameJobDialog";
import {
  AnnotationJobProgressBar,
  LockChip,
  M3ImageTab,
  UserAvatarBadge,
} from "./AnnotateBoardUi";
import {
  getBatchDisplayTitle,
  getLabelerName,
  type SortOption,
} from "./annotateBoardUtils";
import {
  getBatchImages,
  getProjectBatch,
  renameBatchDisplayName,
  type ProjectImage,
} from "../shared/projectDatasetStore";
import { useProjectDataset } from "../shared/useProjectDataset";
import { pe } from "../shared/projectM3Classes";
import "./project-annotate-board.css";

type ImageTab = "unannotated" | "annotated";

function sortImages(images: ProjectImage[], sortBy: SortOption): ProjectImage[] {
  const list = [...images];
  if (sortBy === "name") {
    return list.sort((a, b) => a.name.localeCompare(b.name, "en"));
  }
  return list;
}

export function AnnotationJobDetailView({
  projectSlug,
  batchId,
  onClose,
  onStartAnnotating,
}: {
  projectSlug: string;
  batchId: string;
  onClose: () => void;
  onStartAnnotating: () => void;
}) {
  const { t } = useTranslation("projects");
  useProjectDataset(projectSlug);
  const batch = getProjectBatch(projectSlug, batchId);
  const allImages = getBatchImages(projectSlug, batchId);
  const [imageTab, setImageTab] = useState<ImageTab>("unannotated");
  const [sortBy] = useState<SortOption>("newest");
  const [previewImageId, setPreviewImageId] = useState<string | null>(null);
  const [reassignOpen, setReassignOpen] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);

  const title = batch ? getBatchDisplayTitle(batch) : "";
  const labeler = batch?.labeler ?? getLabelerName();
  const assignedAt = batch?.assignedAt ?? batch?.createdAt;

  const filteredImages = useMemo(() => {
    const tabbed =
      imageTab === "annotated"
        ? allImages.filter((img) => img.annotated)
        : allImages.filter((img) => !img.annotated);
    return sortImages(tabbed, sortBy);
  }, [allImages, imageTab, sortBy]);

  const unannotatedCount = allImages.filter((img) => !img.annotated).length;
  const annotatedCount = allImages.filter((img) => img.annotated).length;
  const previewImage = previewImageId ? allImages.find((img) => img.id === previewImageId) : null;

  if (!batch) return null;

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-background">
      <header
        className={cn(
          "flex w-full shrink-0 flex-row items-center gap-3 border-b px-4 py-4 md:px-6",
          pe.outline,
          "bg-card",
        )}
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h2 className={cn(pe.titleMd, "truncate")}>{title}</h2>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              className="shrink-0 rounded-full shadow-none"
              aria-label={t("annotateBoard.renameBatch")}
              onClick={() => setRenameOpen(true)}
            >
              <i className="far fa-pen-to-square text-xs text-muted-foreground" aria-hidden />
            </Button>
          </div>
        </div>
        <div className="flex shrink-0 flex-row items-center gap-2">
          <Button type="button" size="sm" className="gap-2 rounded-[var(--radius-full)] shadow-none" onClick={onStartAnnotating}>
            <i className="far fa-object-group text-sm" aria-hidden />
            {t("annotateBoard.startAnnotating")}
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled
            className="gap-2 rounded-[var(--radius-full)] opacity-70 shadow-none"
          >
            {t("annotateBoard.jobDetail.submitForReview")}
            <LockChip />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="rounded-full shadow-none"
            aria-label={t("annotateBoard.jobDetail.close")}
            onClick={onClose}
          >
            <i className="far fa-times" aria-hidden />
          </Button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden md:flex-row">
        <aside
          className={cn(
            "m3-job-detail-sidebar z-20 flex w-full shrink-0 flex-col gap-4 overflow-y-auto p-6 md:w-80 md:border-r md:shadow-sm",
          )}
        >
          <div>
            <h3 className={pe.fieldLabel}>{t("annotateBoard.jobDetail.progress")}</h3>
            <AnnotationJobProgressBar projectSlug={projectSlug} batchId={batchId} className="pt-2" />
          </div>

          <AnnotationInstructionsSection projectSlug={projectSlug} batchId={batchId} />

          <div className="flex flex-col gap-2">
            <div className="flex flex-row items-center justify-between">
              <h3 className={pe.fieldLabel}>{t("annotateBoard.jobDetail.assignment")}</h3>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                className="h-auto px-1 text-primary shadow-none"
                onClick={() => setReassignOpen(true)}
              >
                <i className="fas fa-edit text-[10px]" aria-hidden /> {t("annotateBoard.jobDetail.reassign")}
              </Button>
            </div>
            <div className="flex flex-row gap-3">
              <UserAvatarBadge name={labeler} />
              <div className="min-w-0 flex-1">
                <div className="text-sm text-foreground">{labeler}</div>
                <div className="font-mono text-xs text-muted-foreground">{t("annotateBoard.labelerRole")}</div>
              </div>
            </div>
          </div>

          <div>
            <h3 className={pe.fieldLabel}>{t("annotateBoard.jobDetail.timeline")}</h3>
            <div className="relative py-4 pl-1">
              <div
                className="absolute bg-[var(--outline-variant)]"
                style={{ left: 15, width: 2, top: "1.5rem", bottom: "0.5rem" }}
              />
              <div className="relative flex flex-row gap-3 pb-2">
                <UserAvatarBadge name={labeler} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-foreground">
                    {t("annotateBoard.jobDetail.jobAssigned", { name: labeler })}
                  </p>
                  <p className="font-mono text-xs text-muted-foreground">
                    {assignedAt
                      ? new Date(assignedAt).toLocaleString("zh-CN", {
                      year: "numeric",
                      month: "numeric",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                      second: "2-digit",
                      hour12: false,
                    })
                      : "—"}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </aside>

        <div className="relative flex min-h-0 flex-1 flex-col bg-card md:bg-transparent">
          <div className="flex h-full min-h-0 flex-col">
            <div
              className={cn(
                "flex w-full flex-row items-end gap-1 border-b px-4 pt-2 md:sticky md:top-0 md:z-10 md:bg-card",
                pe.outline,
              )}
              role="tablist"
            >
              <M3ImageTab
                active={imageTab === "unannotated"}
                label={t("annotateBoard.jobDetail.tabUnannotated")}
                count={unannotatedCount}
                onClick={() => setImageTab("unannotated")}
              />
              <M3ImageTab
                active={imageTab === "annotated"}
                label={t("annotateBoard.jobDetail.tabAnnotated")}
                count={annotatedCount}
                onClick={() => setImageTab("annotated")}
              />
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 md:px-8">
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
                {filteredImages.map((img) => (
                  <li key={img.id} className="group relative list-none">
                    <div className={cn(pe.card, "overflow-hidden p-2 shadow-none transition-colors hover:bg-[var(--state-hover)]")}>
                      <div
                        className="m3-image-card-thumb cursor-pointer"
                        style={{ backgroundImage: `url("${img.previewUrl}")` }}
                        role="button"
                        tabIndex={0}
                        aria-label={t("annotateBoard.previewImage", { name: img.name })}
                        onClick={() => setPreviewImageId(img.id)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") setPreviewImageId(img.id);
                        }}
                      />
                      <p
                        title={img.name}
                        className="mt-2 truncate text-center text-[11px] font-normal text-muted-foreground"
                      >
                        {img.name}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      size="icon-xs"
                      className="absolute left-3 top-3 size-6 rounded-[var(--radius-xs)] opacity-0 shadow-sm transition-opacity group-hover:opacity-100"
                      aria-label={t("annotateBoard.jobDetail.previewImage")}
                      onClick={() => setPreviewImageId(img.id)}
                    >
                      <i className="fas fa-expand-alt text-[10px]" aria-hidden />
                    </Button>
                  </li>
                ))}
              </ul>
              {filteredImages.length === 0 ? (
                <p className={cn(pe.body, "py-12 text-center")}>
                  {t("annotateBoard.jobDetail.noTabImages", {
                    tab:
                      imageTab === "annotated"
                        ? t("annotateBoard.jobDetail.tabAnnotatedShort")
                        : t("annotateBoard.jobDetail.tabUnannotatedShort"),
                  })}
                </p>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      {previewImage ? (
        <BatchImagePreviewLightbox
          image={previewImage}
          onClose={() => setPreviewImageId(null)}
        />
      ) : null}

      <ReassignJobDialog
        projectSlug={projectSlug}
        batchId={batchId}
        open={reassignOpen}
        onOpenChange={setReassignOpen}
      />

      <RenameJobDialog
        open={renameOpen}
        onOpenChange={setRenameOpen}
        currentName={title}
        onSubmit={(newName) => {
          renameBatchDisplayName(projectSlug, batchId, newName);
        }}
      />
    </div>
  );
}
