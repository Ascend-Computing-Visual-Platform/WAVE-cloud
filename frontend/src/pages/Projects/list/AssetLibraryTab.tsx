import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, InputAffix, InputSlot } from "@/components/ui/input";
import { M3Select } from "@/components/ui/select";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { ScrollAreaFill } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { Checkbox } from "@/components/ui/checkbox";
import { m3ToolbarInputClassName } from "@/lib/m3Classes";
import { cn } from "@/lib/utils";
import { downloadJsonFile } from "@/lib/uiFeedback";
import {
  bulkDeleteImages,
  bulkUpdateTags,
  queryDatasetAnnotations,
} from "@/api/datasets";
import { getPreference, updatePreference } from "@/api/preferences";
import type { ProjectSummary } from "@/types/workspace";
import { pe } from "../shared/projectM3Classes";
import { DatasetImageCard } from "../dataset/DatasetImageCard";
import { DatasetAnnotationThumb } from "../dataset/DatasetAnnotationThumb";
import { BatchImagePreviewLightbox } from "../annotate/BatchImagePreviewLightbox";
import { BulkTagDialog } from "../dataset/BulkTagDialog";
import { BulkDeleteDialog } from "../dataset/BulkDeleteDialog";
import {
  formatPageRange,
  paginateImages,
  type DatasetSortOption,
} from "../dataset/datasetBrowseUtils";
import { formatProjectDisplayLabel } from "../shared/projectI18nUtils";
import { getProjectDataset, removeImagesFromProject, subscribeProjectDataset } from "../shared/projectDatasetStore";
import { AssetAddToProjectDialog } from "./AssetAddToProjectDialog";
import {
  FILTER_ALL,
  SPLIT_LABELS,
  groupKeysByProject,
  imageKey,
  loadWorkspaceImages,
  type WorkspaceImage,
} from "./assetLibraryUtils";
import "../dataset/project-dataset-browse.css";

const PAGE_SIZE_OPTIONS = [25, 50, 100] as const;
const SORT_VALUES: DatasetSortOption[] = ["newest", "oldest", "name"];

export function AssetLibraryTab({ projects }: { projects: ProjectSummary[] }) {
  const { t } = useTranslation("projects");
  const navigate = useNavigate();
  const imageSearchInputRef = useRef<HTMLInputElement>(null);

  // 状态声明
  const [searchQuery, setSearchQuery] = useState("");
  const [filenameFilter, setFilenameFilter] = useState("");
  const [splitFilter, setSplitFilter] = useState(FILTER_ALL);
  const [projectFilter, setProjectFilter] = useState(FILTER_ALL);
  const [sortBy, setSortBy] = useState<DatasetSortOption>("newest");
  const [showAnnotations, setShowAnnotationsState] = useState(true);
  const [viewMode, setViewMode] = useState<"list" | "grid">("grid");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(50);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [previewImage, setPreviewImage] = useState<WorkspaceImage | null>(null);
  const [tagDialogOpen, setTagDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [addToProjectOpen, setAddToProjectOpen] = useState(false);
  const [images, setImages] = useState<WorkspaceImage[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [browseRevision, setBrowseRevision] = useState(0);
  const [remoteAnnotationByKey, setRemoteAnnotationByKey] = useState<Record<string, unknown>>({});

  // 偏好同步
  useEffect(() => {
    void (async () => {
      try {
        const value = await getPreference("dataset.showAnnotations");
        if (typeof value === "boolean") setShowAnnotationsState(value);
      } catch {
        // 使用默认值
      }
    })();
  }, []);

  const setShowAnnotations = useCallback((value: boolean | ((prev: boolean) => boolean)) => {
    setShowAnnotationsState((prev) => {
      const next = typeof value === "function" ? value(prev) : value;
      void updatePreference("dataset.showAnnotations", next).catch(() => {});
      return next;
    });
  }, []);

  // 订阅数据集变化
  useEffect(() => {
    const unsubscribe = subscribeProjectDataset(() => setBrowseRevision((n) => n + 1));
    return () => { unsubscribe(); };
  }, []);

  // 加载工作区图片
  const loadingRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    // 用 ref 同步 loading 状态，避免 effect 内直接 setState
    if (!loadingRef.current) {
      loadingRef.current = true;
    }

    void loadWorkspaceImages(projects, projectFilter, {
      q: searchQuery,
      filename: filenameFilter,
      split: splitFilter,
      sort: sortBy,
    })
      .then((result) => {
        if (!cancelled) {
          setImages(result);
          setLoading(false);
          setLoadError(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setImages([]);
          setLoading(false);
          setLoadError(true);
        }
      });

    return () => {
      cancelled = true;
      loadingRef.current = false;
    };
  }, [projects, projectFilter, searchQuery, filenameFilter, splitFilter, sortBy, browseRevision]);

  // 页码重置辅助（在各 filter onChange 中调用）
  const resetPage = useCallback(() => setPage(1), []);

  // 分页计算
  const filteredCount = images.length;
  const totalPages = Math.max(1, Math.ceil(filteredCount / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageImages = useMemo(
    () => paginateImages(images, safePage, pageSize),
    [images, safePage, pageSize],
  );

  // 加载标注数据
  const pageImageKeys = useMemo(() => pageImages.map(imageKey).join(","), [pageImages]);
  const prevAnnotationDepsRef = useRef({ showAnnotations, pageImageKeys });

  useEffect(() => {
    const prev = prevAnnotationDepsRef.current;
    const depsChanged =
      prev.showAnnotations !== showAnnotations || prev.pageImageKeys !== pageImageKeys;
    prevAnnotationDepsRef.current = { showAnnotations, pageImageKeys };

    if (!showAnnotations || !pageImageKeys) {
      if (depsChanged) setRemoteAnnotationByKey({});
      return;
    }

    const byProject = new Map<string, string[]>();
    for (const img of pageImages) {
      const list = byProject.get(img.projectSlug) ?? [];
      list.push(img.id);
      byProject.set(img.projectSlug, list);
    }

    let cancelled = false;
    void (async () => {
      const merged: Record<string, unknown> = {};
      await Promise.all(
        Array.from(byProject.entries()).map(async ([projectSlug, ids]) => {
          try {
            const remote = await queryDatasetAnnotations(projectSlug, ids, projectSlug);
            for (const [id, data] of Object.entries(remote)) {
              merged[`${projectSlug}:${id}`] = data;
            }
          } catch {
            // 忽略单项目标注加载失败
          }
        }),
      );
      if (!cancelled) setRemoteAnnotationByKey(merged);
    })();

    return () => {
      cancelled = true;
    };
  }, [showAnnotations, pageImageKeys, pageImages]);

  // 合并标注数据
  const annotationByKey = useMemo(() => {
    if (!showAnnotations) return {};
    const merged: Record<string, unknown> = { ...remoteAnnotationByKey };
    for (const img of pageImages) {
      const key = imageKey(img);
      if (merged[key]) continue;
      const local = getProjectDataset(img.projectSlug).annotationsByImageId[img.id];
      if (!local) continue;
      if (Array.isArray(local)) {
        if (local.length > 0) merged[key] = local;
      } else {
        merged[key] = local;
      }
    }
    return merged;
  }, [showAnnotations, pageImages, remoteAnnotationByKey]);

  // 筛选选项
  const projectOptions = useMemo(
    () => [
      { value: FILTER_ALL, label: t("assetLibrary.allProjects") },
      ...projects.map((p) => ({
        value: p.slug,
        label: formatProjectDisplayLabel(p.name),
      })),
    ],
    [projects, t],
  );

  const splitOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const img of images) {
      const value = img.split ?? "unassigned";
      counts.set(value, (counts.get(value) ?? 0) + 1);
    }
    return [
      { value: FILTER_ALL, label: t("assetLibrary.allSplits") },
      ...Object.entries(SPLIT_LABELS).map(([value, label]) => ({
        value,
        label: counts.has(value) ? `${label} (${counts.get(value)})` : label,
      })),
    ];
  }, [images, t]);

  // 选择逻辑
  const allFilteredSelected =
    filteredCount > 0 && images.every((img) => selectedIds.has(imageKey(img)));

  function toggleSelect(img: WorkspaceImage) {
    const key = imageKey(img);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function toggleSelectAll() {
    if (allFilteredSelected) {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        for (const img of images) next.delete(imageKey(img));
        return next;
      });
      return;
    }
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const img of images) next.add(imageKey(img));
      return next;
    });
  }

  // 导出功能
  const handleExport = useCallback(() => {
    const exportImages =
      selectedIds.size > 0
        ? images.filter((img) => selectedIds.has(imageKey(img)))
        : images;
    const exportData = {
      images: exportImages.map((img) => ({
        id: img.id,
        name: img.name,
        project: img.projectName,
        project_slug: img.projectSlug,
        annotated: img.annotated,
        split: img.split,
      })),
      exported_at: new Date().toISOString(),
      total_count: exportImages.length,
    };
    downloadJsonFile(exportData, `asset-library-export-${Date.now()}.json`);
    toast.success(t("assetLibrary.exportDone"));
  }, [images, selectedIds, t]);

  // 批量操作
  const handleBulkAction = useCallback(
    (action: string) => {
      if (selectedIds.size === 0) return;
      switch (action) {
        case "addTags":
          setTagDialogOpen(true);
          break;
        case "newProject":
          void navigate("/projects/create");
          toast.info(t("assetLibrary.newProjectHint"));
          break;
        case "addToProject":
          setAddToProjectOpen(true);
          break;
        case "delete":
          setDeleteDialogOpen(true);
          break;
        default:
          break;
      }
    },
    [selectedIds, navigate, t],
  );

  const handleTagConfirm = useCallback(
    async (tags: string[], mode: "add" | "replace" | "remove") => {
      if (selectedIds.size === 0) return;
      const grouped = groupKeysByProject(selectedIds);
      let updated = 0;
      try {
        await Promise.all(
          Array.from(grouped.entries()).map(async ([projectSlug, imageIds]) => {
            const result = await bulkUpdateTags(projectSlug, imageIds, tags, mode, projectSlug);
            updated += result.updated;
          }),
        );
        toast.success(t("assetLibrary.tagsUpdated", { count: updated }));
        setSelectedIds(new Set());
        setTagDialogOpen(false);
        setBrowseRevision((n) => n + 1);
      } catch {
        toast.error(t("assetLibrary.tagsUpdateFailed"));
      }
    },
    [selectedIds, t],
  );

  const handleDeleteConfirm = useCallback(async () => {
    if (selectedIds.size === 0) return;
    const deleteCount = selectedIds.size;
    const grouped = groupKeysByProject(selectedIds);
    let removed = 0;

    for (const [projectSlug, imageIds] of grouped.entries()) {
      removed += removeImagesFromProject(projectSlug, imageIds);
      try {
        await bulkDeleteImages(projectSlug, imageIds, projectSlug);
      } catch {
        // 图片可能仅存于前端内存
      }
    }

    if (removed === 0 && grouped.size > 0) {
      toast.error(t("assetLibrary.deleteFailed"));
      return;
    }

    setSelectedIds(new Set());
    setDeleteDialogOpen(false);
    toast.success(t("assetLibrary.deleted", { count: deleteCount }));
    setBrowseRevision((n) => n + 1);
  }, [selectedIds, t]);

  const handleAddToProject = useCallback(
    (targetSlug: string) => {
      const target = projects.find((p) => p.slug === targetSlug);
      if (!target) return;
      setAddToProjectOpen(false);
      void navigate(`/projects/${targetSlug}/dataset`);
      toast.info(t("assetLibrary.addToProjectNavigate", { name: formatProjectDisplayLabel(target.name) }));
    },
    [projects, navigate, t],
  );

  const handleSearchByImage = useCallback(
    (file: File) => {
      const baseName = file.name.replace(/\.[^.]+$/, "");
      setSearchQuery(baseName);
      setFilenameFilter(file.name);
      toast.info(t("assetLibrary.searchByImageApplied", { name: file.name }));
    },
    [t],
  );

  const sortLabel = useCallback(
    (opt: DatasetSortOption) => {
      if (opt === "newest") return t("assetLibrary.sortNewest");
      if (opt === "oldest") return t("assetLibrary.sortOldest");
      return t("assetLibrary.sortName");
    },
    [t],
  );

  return (
    <div className="m3-asset-library">
      <div className="flex h-full min-h-0 w-full flex-col px-4 sm:px-8">
        <div className="flex h-full min-h-0 flex-col overflow-hidden">
          <div className="m3-dataset-controls flex h-auto flex-col pb-2 pt-6">
            <div className="mx-auto flex w-full max-w-5xl flex-col gap-3.5">
              <div className="flex flex-col gap-3 pt-3">
                {/* 搜索栏 */}
                <div className="flex items-center">
                  <div className="flex h-9 w-full items-stretch gap-2">
                    <div className="h-full min-w-0 flex-1">
                      <InputSlot className="h-full">
                        <Input
                          type="search"
                          size="sm"
                          className="h-full pr-24 font-mono text-xs"
                          placeholder={t("assetLibrary.searchPlaceholder")}
                          value={searchQuery}
                          onChange={(e) => { setSearchQuery(e.target.value); resetPage(); }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") setBrowseRevision((n) => n + 1);
                          }}
                          aria-label={t("assetLibrary.searchPlaceholder")}
                        />
                        <InputAffix side="end" className="flex h-full items-center gap-1">
                          {searchQuery ? (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              className="size-8"
                              aria-label={t("assetLibrary.clearSearch")}
                              onClick={() => setSearchQuery("")}
                            >
                              <i className="far fa-times" aria-hidden />
                            </Button>
                          ) : (
                            <span className="w-5" aria-hidden />
                          )}
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            className="h-full rounded-l-none shadow-none"
                            onClick={() => setBrowseRevision((n) => n + 1)}
                          >
                            <i className="far fa-search" aria-hidden />
                            {t("assetLibrary.search")}
                          </Button>
                        </InputAffix>
                      </InputSlot>
                    </div>
                    <div className="flex h-full shrink-0">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        className="h-9 gap-2 shadow-none"
                        onClick={handleExport}
                        disabled={images.length === 0}
                        title={t("assetLibrary.exportTitle")}
                      >
                        <i className="far fa-download" aria-hidden />
                        {t("assetLibrary.export")}
                      </Button>
                    </div>
                  </div>
                </div>

                {/* 筛选器行 */}
                <div className="flex flex-row flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-row flex-wrap items-center gap-1.5">
                    <Input
                      className={cn(m3ToolbarInputClassName, "w-44")}
                      placeholder={t("assetLibrary.filterFilename")}
                      value={filenameFilter}
                      onChange={(e) => { setFilenameFilter(e.target.value); resetPage(); }}
                    />
                    <M3Select
                      value={splitFilter}
                      onValueChange={(v) => { setSplitFilter(v); resetPage(); }}
                      aria-label={t("assetLibrary.filterSplit")}
                      prefix={<span className="text-muted-foreground">{t("assetLibrary.filterSplit")}：</span>}
                      options={splitOptions}
                    />
                    <M3Select
                      value={projectFilter}
                      onValueChange={(v) => { setProjectFilter(v); resetPage(); }}
                      aria-label={t("assetLibrary.filterProjects")}
                      prefix={<span className="text-muted-foreground">{t("assetLibrary.filterProjects")}：</span>}
                      options={projectOptions}
                    />
                    <M3Select
                      value={sortBy}
                      onValueChange={(v) => { setSortBy(v as DatasetSortOption); resetPage(); }}
                      aria-label={t("datasetPage.sortBy")}
                      prefix={<span className="text-muted-foreground">{t("datasetPage.sortBy")}：</span>}
                      options={SORT_VALUES.map((opt) => ({ value: opt, label: sortLabel(opt) }))}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="gap-1.5 shadow-none"
                      onClick={() => imageSearchInputRef.current?.click()}
                    >
                      <i className="far fa-image text-xs text-muted-foreground" aria-hidden />
                      {t("assetLibrary.searchByImage")}
                    </Button>
                    <input
                      ref={imageSearchInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleSearchByImage(file);
                        e.target.value = "";
                      }}
                    />
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Button
                      type="button"
                      variant={showAnnotations ? "secondary" : "outline"}
                      size="sm"
                      className="mr-2 gap-1.5 shadow-none"
                      aria-pressed={showAnnotations}
                      onClick={() => setShowAnnotations((prev) => !prev)}
                    >
                      <i className="far fa-vector-square text-xs" aria-hidden />
                      {t("assetLibrary.showAnnotations")}
                    </Button>
                    <SegmentedControl
                      size="icon"
                      value={viewMode}
                      onChange={(mode) => setViewMode(mode)}
                      items={[
                        {
                          value: "list",
                          ariaLabel: t("assetLibrary.listView"),
                          icon: <i className="far fa-list-ul" aria-hidden />,
                        },
                        {
                          value: "grid",
                          ariaLabel: t("assetLibrary.gridView"),
                          icon: <i className="far fa-th" aria-hidden />,
                        },
                      ]}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 图片网格/列表 */}
          <ScrollAreaFill
            id="imageGridContainer"
            className="relative mx-auto min-h-0 w-full max-w-5xl flex-1"
          >
            {loading ? (
              <ul className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5 2xl:grid-cols-6">
                {Array.from({ length: 12 }, (_, i) => (
                  <li key={i}>
                    <Skeleton className="aspect-square w-full rounded-lg" />
                  </li>
                ))}
              </ul>
            ) : loadError ? (
              <div className="flex flex-col items-center gap-3 py-16 text-center">
                <p className="text-sm text-muted-foreground">{t("assetLibrary.loadFailed")}</p>
                <Button type="button" size="sm" onClick={() => setBrowseRevision((n) => n + 1)}>
                  {t("assetLibrary.retry")}
                </Button>
              </div>
            ) : filteredCount === 0 ? (
              <p className={cn(pe.body, "py-16 text-center")}>{t("assetLibrary.empty")}</p>
            ) : viewMode === "grid" ? (
              <ul
                data-test="searchResultsList"
                className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5 2xl:grid-cols-6"
                style={{ willChange: "contents" }}
              >
                {pageImages.map((img) => {
                  const key = imageKey(img);
                  return (
                    <DatasetImageCard
                      key={key}
                      image={img}
                      selected={selectedIds.has(key)}
                      showAnnotations={showAnnotations}
                      annotationData={annotationByKey[key]}
                      onToggleSelect={() => toggleSelect(img)}
                      onPreview={() => setPreviewImage(img)}
                    />
                  );
                })}
              </ul>
            ) : (
              <ul className="mb-8 flex flex-col gap-2">
                {pageImages.map((img) => {
                  const key = imageKey(img);
                  return (
                    <li
                      key={key}
                      className="flex items-center gap-3 rounded-md border border-(--outline-variant) p-2"
                    >
                      <Checkbox
                        checked={selectedIds.has(key)}
                        onCheckedChange={() => toggleSelect(img)}
                        aria-label={img.name}
                      />
                      <DatasetAnnotationThumb
                        src={img.previewUrl}
                        annotationData={annotationByKey[key]}
                        showAnnotations={showAnnotations}
                        fit="cover"
                        className="size-12 shrink-0 rounded"
                        onClick={() => setPreviewImage(img)}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm">{img.name}</p>
                        <p className="truncate text-xs text-muted-foreground">{img.projectName}</p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </ScrollAreaFill>

          {/* 选择栏和分页 */}
          {filteredCount > 0 ? (
            <>
              <div className="m3-dataset-selection-bar">
                <div className="flex flex-row flex-wrap items-center gap-3">
                  <label className="flex cursor-pointer select-none items-center">
                    <span className="relative flex size-6 items-center justify-center overflow-hidden rounded-md border border-(--outline-variant) bg-card shadow-sm">
                      <i
                        className={cn(
                          "far fa-check text-xs",
                          allFilteredSelected ? "text-primary" : "text-muted-foreground",
                        )}
                        aria-hidden
                      />
                      <input
                        type="checkbox"
                        className="absolute inset-0 size-6 cursor-pointer opacity-0"
                        checked={allFilteredSelected}
                        onChange={toggleSelectAll}
                      />
                    </span>
                    <span className="cursor-pointer pl-2 text-sm text-muted-foreground">
                      {t("assetLibrary.selectedCount", { count: selectedIds.size })}
                    </span>
                  </label>
                  <div className="flex flex-row flex-wrap items-center gap-2">
                    {[
                      { icon: "fa-tag", label: t("assetLibrary.bulkAddTags"), action: "addTags" },
                      { icon: "fa-folder-plus", label: t("assetLibrary.bulkNewProject"), action: "newProject" },
                      { icon: "fa-arrow-right", label: t("assetLibrary.bulkAddToProject"), action: "addToProject" },
                      { icon: "fa-trash-alt", label: t("assetLibrary.bulkDelete"), action: "delete" },
                    ].map(({ icon, label, action }) => (
                      <Button
                        key={label}
                        type="button"
                        variant="secondary"
                        size="xs"
                        className="gap-1.5 shadow-none"
                        disabled={selectedIds.size === 0}
                        onClick={() => handleBulkAction(action)}
                      >
                        <i className={cn("far", icon)} aria-hidden />
                        {label}
                      </Button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="m3-dataset-footer">
                <div className="mx-auto flex max-w-5xl flex-row justify-between">
                  <div className="flex flex-row gap-2 pr-3">
                    <span className="flex items-center text-xs text-muted-foreground">
                      {t("datasetPage.imagesPerPage")}
                    </span>
                    <M3Select
                      value={String(pageSize)}
                      onValueChange={(v) => {
                        setPageSize(Number(v));
                        setPage(1);
                      }}
                      compact
                      aria-label={t("datasetPage.imagesPerPage")}
                      triggerClassName="shadow-none"
                      options={PAGE_SIZE_OPTIONS.map((n) => ({
                        value: String(n),
                        label: String(n),
                      }))}
                    />
                  </div>
                  <div className="flex flex-row items-center pl-4">
                    <Button
                      type="button"
                      variant="secondary"
                      size="icon-xs"
                      className="size-6 rounded-full shadow-none"
                      disabled={safePage <= 1}
                      aria-label={t("datasetPage.previousPage")}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                    >
                      <i className="far fa-chevron-left text-[10px]" aria-hidden />
                    </Button>
                    <span className="flex shrink-0 items-center whitespace-nowrap px-3 text-xs text-muted-foreground">
                      <span className="mr-1 font-semibold text-foreground">
                        {formatPageRange(safePage, pageSize, filteredCount)}
                      </span>
                      {t("datasetPage.pageOf", { total: filteredCount })}
                    </span>
                    <Button
                      type="button"
                      variant="secondary"
                      size="icon-xs"
                      className="size-6 rounded-full shadow-none"
                      disabled={safePage >= totalPages}
                      aria-label={t("datasetPage.nextPage")}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    >
                      <i className="far fa-chevron-right text-[10px]" aria-hidden />
                    </Button>
                  </div>
                  <div className="w-20" />
                </div>
              </div>
            </>
          ) : null}
        </div>
      </div>

      {/* 预览和对话框 */}
      {previewImage ? (
        <BatchImagePreviewLightbox
          image={previewImage}
          showAnnotations={showAnnotations}
          annotationData={annotationByKey[imageKey(previewImage)]}
          onClose={() => setPreviewImage(null)}
        />
      ) : null}

      <BulkTagDialog
        open={tagDialogOpen}
        onOpenChange={setTagDialogOpen}
        selectedCount={selectedIds.size}
        onConfirm={handleTagConfirm}
      />

      <BulkDeleteDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        selectedCount={selectedIds.size}
        onConfirm={handleDeleteConfirm}
      />

      <AssetAddToProjectDialog
        open={addToProjectOpen}
        onOpenChange={setAddToProjectOpen}
        projects={projects}
        selectedCount={selectedIds.size}
        onConfirm={handleAddToProject}
      />
    </div>
  );
}
