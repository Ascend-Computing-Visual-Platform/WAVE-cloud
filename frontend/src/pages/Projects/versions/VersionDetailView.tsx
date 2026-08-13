import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { InputField } from "@/components/ui/input";
import { ScrollAreaX } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import {
  deleteProjectVersion,
  exportVersion,
  getVersionImages,
  renameProjectVersion,
} from "@/api/versions";
import { apiErrorMessage, resolveMediaUrl } from "@/api/client";
import { downloadJsonFile } from "@/lib/uiFeedback";
import { cardClass, iconFrameClass, sectionTitleClass } from "@/lib/m3Classes";
import type { ProjectVersionItem, VersionImageItem, JobItem } from "@/types/api";
import { getAugmentationConfig, augSummaryText } from "./augmentationTypes";
import type { AugmentationStep } from "./augmentationTypes";
import { getPreprocessingConfig, preprocessingSummary } from "./preprocessingTypes";
import type { PreprocessingStep } from "./preprocessingTypes";
import { SplitStatCards } from "./SplitDisplay";
import { TrainingProgressSection } from "./TrainingProgressSection";

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleDateString("zh-CN", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  } catch {
    return iso;
  }
}

function parsePreprocessingSteps(items: Record<string, unknown>[]): PreprocessingStep[] {
  return items.map((item, i) => ({
    id: `pp_detail_${i}`,
    type: (item.type as string) ?? "auto-orient",
    params: { ...item },
  })) as PreprocessingStep[];
}

function parseAugmentationSteps(items: Record<string, unknown>[]): AugmentationStep[] {
  return items.map((item, i) => ({
    id: `aug_detail_${i}`,
    type: (item.type as string) ?? "brightness",
    params: { ...item },
  })) as AugmentationStep[];
}

export function VersionDetailView({
  version,
  projectSlug,
  workspaceSlug,
  datasetHref,
  imagesHref,
  trainHref,
  onRenamed,
  onDeleted,
  trainingJob,
  onTrainingJobChanged,
}: {
  version: ProjectVersionItem;
  projectSlug: string;
  workspaceSlug: string;
  datasetHref: string;
  imagesHref: string;
  trainHref: string;
  onRenamed: (updated: ProjectVersionItem) => void;
  onDeleted: () => void;
  trainingJob?: JobItem | null;
  onTrainingJobChanged?: (job: JobItem) => void;
}) {
  const { t } = useTranslation("projects");
  const [images, setImages] = useState<VersionImageItem[]>([]);
  const [imagesLoading, setImagesLoading] = useState(true);
  const [renameOpen, setRenameOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [newName, setNewName] = useState(version.name);

  useEffect(() => {
    if (!workspaceSlug) return;
    let cancelled = false;

    void (async () => {
      await Promise.resolve();
      if (cancelled) return;
      setImagesLoading(true);
      try {
        const res = await getVersionImages(workspaceSlug, projectSlug, version.id, 0, 12);
        if (!cancelled) setImages(res.images);
      } catch {
        // ignore
      } finally {
        if (!cancelled) setImagesLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [workspaceSlug, projectSlug, version.id]);

  useEffect(() => {
    void Promise.resolve().then(() => setNewName(version.name));
  }, [version.name]);

  async function handleRename() {
    const trimmed = newName.trim();
    if (!trimmed || trimmed === version.name) {
      setRenameOpen(false);
      return;
    }
    setRenaming(true);
    try {
      const updated = await renameProjectVersion(workspaceSlug, projectSlug, version.id, trimmed);
      onRenamed(updated);
      toast.success(t("versionDetail.renamed"));
      setRenameOpen(false);
    } catch (err) {
      toast.error(apiErrorMessage(err, t("versionDetail.renameFailed")));
    } finally {
      setRenaming(false);
    }
  }

  async function handleDelete() {
    setDeleting(true);
    try {
      await deleteProjectVersion(workspaceSlug, projectSlug, version.id);
      toast.success(t("versionDetail.deleted"));
      onDeleted();
      setDeleteOpen(false);
    } catch (err) {
      toast.error(apiErrorMessage(err, t("versionDetail.deleteFailed")));
    } finally {
      setDeleting(false);
    }
  }

  const [exporting, setExporting] = useState(false);

  async function handleExport() {
    setExporting(true);
    try {
      const data = await exportVersion(workspaceSlug, projectSlug, version.id);
      downloadJsonFile(data, `version-${version.version_num}-export.json`);
      toast.success("版本导出已下载");
    } catch (err) {
      toast.error(apiErrorMessage(err, "导出版本失败"));
    } finally {
      setExporting(false);
    }
  }

  const ppSteps = parsePreprocessingSteps(version.preprocessing);
  const augSteps = parseAugmentationSteps(version.augmentation);

  return (
    <>
      <div className="flex flex-col gap-6">
        {/* ── 版本标题卡 ── */}
        <div className={cardClass}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3">
              <span className={iconFrameClass("accent", "md")}>
                <i className="far fa-code-branch text-base" aria-hidden />
              </span>
              <div className="min-w-0">
                <div className="flex min-w-0 items-center gap-2">
                  <Badge variant="default" className="font-mono">v{version.version_num}</Badge>
                  <h2 className="truncate text-xl font-semibold text-foreground">{version.name}</h2>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">
                  {formatDate(version.created_at)}
                  {version.created_by_name ? (
                    <span className="ml-2 inline-flex items-center gap-1">
                      <i className="fas fa-circle-user text-xs" aria-hidden />
                      {version.created_by_name}
                    </span>
                  ) : null}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="secondary" size="toolbar" className="gap-1.5" disabled={exporting} onClick={() => void handleExport()}>
                <i className={exporting ? "far fa-spinner fa-spin" : "far fa-download"} aria-hidden />
                <span>
                  {exporting ? t("versionDetail.downloading") : t("versionDetail.download")}
                  <span className="hidden lg:inline"> {t("versionDetail.dataset")}</span>
                </span>
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="secondary" size="toolbar" className="justify-center">
                    {t("versionDetail.edit")}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-40">
                  <DropdownMenuItem
                    onClick={() => {
                      setNewName(version.name);
                      setRenameOpen(true);
                    }}
                  >
                    <i className="far fa-pen" aria-hidden />
                    {t("versionDetail.rename")}
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem variant="destructive" onClick={() => setDeleteOpen(true)}>
                    <i className="far fa-trash" aria-hidden />
                    {t("versionDetail.deleteVersion")}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </div>

        {/* ── 训练状态 / 空态 ── */}
        {trainingJob ? (
          <TrainingProgressSection
            job={trainingJob}
            projectSlug={projectSlug}
            versionId={version.id}
            onJobChanged={onTrainingJobChanged}
          />
        ) : (
          <div className={cardClass}>
            <EmptyState
              title={t("versionDetail.noModels")}
              description={t("versionDetail.noModelsDesc")}
              action={
                <div className="flex w-full max-w-xs flex-col gap-3 sm:max-w-none sm:flex-row sm:justify-center">
                  <Button size="toolbar" className="gap-2" asChild>
                    <Link to={trainHref}>
                      <i className="far fa-bolt" aria-hidden />
                      {t("versionDetail.trainModel")}
                    </Link>
                  </Button>
                  <Button variant="secondary" size="toolbar" className="gap-2" asChild>
                    <a
                      href="https://docs.roboflow.com/deploy/upload-custom-weights"
                      target="_blank"
                      rel="noreferrer"
                    >
                      <i className="far fa-book-open text-muted-foreground" aria-hidden />
                      {t("versionDetail.howToUploadWeights")}
                    </a>
                  </Button>
                </div>
              }
            />
            <Button variant="ghost" size="xs" className="gap-1.5 text-xs" asChild>
              <Link to={imagesHref}>
                {t("versionDetail.viewAllImages")}
                <i className="far fa-arrow-right" aria-hidden />
              </Link>
            </Button>
          </div>
        )}

        {/* ── 图片 ── */}
        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className={sectionTitleClass}>{t("versionDetail.imageCount", { count: version.image_count })}</h2>
            <Button variant="ghost" size="xs" className="gap-1.5 text-xs" asChild>
              <Link to={imagesHref}>
                {t("versionDetail.viewAllImages")}
                <i className="far fa-arrow-right" aria-hidden />
              </Link>
            </Button>
          </div>
          <div className={cardClass}>
            <ScrollAreaX>
              <div className="flex gap-3 pb-1">
                {imagesLoading ? (
                  Array.from({ length: 4 }).map((_, i) => (
                    <Skeleton key={i} className="size-24 shrink-0 rounded-lg" />
                  ))
                ) : images.length === 0 ? (
                  <p className="py-2 text-sm text-muted-foreground">{t("versionDetail.noImages")}</p>
                ) : (
                  images.map((img) => (
                    <Link
                      key={img.id}
                      to={`${datasetHref}/${img.id}`}
                      className="block size-24 shrink-0 overflow-hidden rounded-lg border border-white/[0.06] bg-[var(--surface-container-high)]"
                    >
                      {img.preview_url ? (
                        <img
                          src={resolveMediaUrl(img.preview_url)}
                          alt={img.filename}
                          title={img.filename}
                          className="size-full object-cover"
                        />
                      ) : (
                        <div className="flex size-full items-center justify-center text-muted-foreground">
                          <i className="far fa-image" aria-hidden />
                        </div>
                      )}
                    </Link>
                  ))
                )}
              </div>
            </ScrollAreaX>
          </div>
        </section>

        {/* ── 划分 ── */}
        <section className="flex flex-col gap-3">
          <h2 className={sectionTitleClass}>{t("versionDetail.splitTitle")}</h2>
          <div className={cardClass}>
            <SplitStatCards
              trainCount={version.train_count}
              validCount={version.valid_count}
              testCount={version.test_count}
            />
          </div>
        </section>

        {/* ── 预处理 ── */}
        <section className="flex flex-col gap-3">
          <h2 className={sectionTitleClass}>{t("versionDetail.preprocessing")}</h2>
          <div className={cardClass}>
            {ppSteps.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("versionDetail.noPreprocessing")}</p>
            ) : (
              <div className="flex flex-col gap-1">
                {ppSteps.map((step) => {
                  const config = getPreprocessingConfig(step.type);
                  return (
                    <div
                      key={step.id}
                      className="flex items-center gap-2 rounded-lg bg-[var(--surface-container)] px-3 py-2 text-sm"
                    >
                      <span className="font-medium text-foreground">{config?.label ?? step.type}:</span>
                      <span className="min-w-0 flex-1 truncate font-mono text-muted-foreground">{preprocessingSummary(step)}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* ── 数据增强 ── */}
        <section className="flex flex-col gap-3">
          <h2 className={sectionTitleClass}>{t("versionDetail.augmentation")}</h2>
          <div className={cardClass}>
            {augSteps.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("versionDetail.noAugmentation")}</p>
            ) : (
              <div className="flex flex-col gap-1">
                {augSteps.map((step) => {
                  const config = getAugmentationConfig(step.type);
                  return (
                    <div
                      key={step.id}
                      className="flex items-center gap-2 rounded-lg bg-[var(--surface-container)] px-3 py-2 text-sm"
                    >
                      <span className="font-medium text-foreground">{config?.label ?? step.type}:</span>
                      <span className="min-w-0 flex-1 truncate font-mono text-muted-foreground">{augSummaryText(step)}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>

      <AlertDialog open={renameOpen} onOpenChange={setRenameOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("versionDetail.renameDialogTitle")}</AlertDialogTitle>
            <AlertDialogDescription>{t("versionDetail.renameDialogDesc")}</AlertDialogDescription>
          </AlertDialogHeader>
          <InputField
            id="renameVersionInput"
            label={t("versionDetail.versionName")}
            value={newName}
            maxLength={50}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void handleRename();
              }
            }}
          />
          <AlertDialogFooter>
            <AlertDialogCancel disabled={renaming}>{t("versionDetail.cancel")}</AlertDialogCancel>
            <AlertDialogAction asChild>
              <Button
                disabled={renaming || !newName.trim() || newName.trim() === version.name}
                onClick={(e) => {
                  e.preventDefault();
                  void handleRename();
                }}
              >
                {renaming ? t("versionDetail.saving") : t("versionDetail.save")}
              </Button>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("versionDetail.deleteDialogTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("versionDetail.deleteDialogDesc")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>{t("versionDetail.cancel")}</AlertDialogCancel>
            <AlertDialogAction asChild>
              <Button
                variant="destructive"
                disabled={deleting}
                onClick={(e) => {
                  e.preventDefault();
                  void handleDelete();
                }}
              >
                {deleting ? t("versionDetail.deleting") : t("versionDetail.delete")}
              </Button>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
