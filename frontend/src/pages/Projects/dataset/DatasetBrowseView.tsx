import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Checkbox } from "@/components/ui/checkbox";
import { Input, InputAffix, InputSlot } from "@/components/ui/input";
import { M3Select } from "@/components/ui/select";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { m3ToolbarInputClassName } from "@/lib/m3Classes";
import { ScrollAreaFill } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { downloadJsonFile } from "@/lib/uiFeedback";
import { BatchImagePreviewLightbox } from "../annotate/BatchImagePreviewLightbox";
import type { ProjectImage } from "../shared/projectDatasetStore";
import { ProjectNoImagesEmptyPanel } from "../shared/ProjectNoImagesEmptyPanel";
import { DatasetImageCard } from "./DatasetImageCard";
import { projectSortLabel } from "../shared/projectI18nUtils";
import {
  filterDatasetImages,
  formatPageRange,
  paginateImages,
  type DatasetSortOption,
  type DatasetViewMode,
} from "./datasetBrowseUtils";
import {
  browseDatasetImages,
  bulkDeleteImages,
  bulkMarkEmpty,
  bulkUpdateSplit,
  bulkUpdateTags,
  queryDatasetAnnotations,
} from "@/api/datasets";
import type { DatasetBrowseFacets, DatasetImageItem } from "@/types/api";
import { removeImagesFromProject, setProjectServerImageTotal } from "../shared/projectDatasetStore";
import { subscribeDatasetBrowseRefresh } from "../shared/projectDatasetHydration";
import { useProjectDataset } from "../shared/useProjectDataset";
import { DatasetAnnotationThumb } from "./DatasetAnnotationThumb";
import { getPreference, updatePreference } from "@/api/preferences";
import { BulkTagDialog } from "./BulkTagDialog";
import { BulkSplitDialog } from "./BulkSplitDialog";
import { BulkDeleteDialog } from "./BulkDeleteDialog";
import "./project-dataset-browse.css";

const PAGE_SIZE_OPTIONS = [25, 50, 100] as const;
const SORT_VALUES: DatasetSortOption[] = ["newest", "oldest", "name"];
const FILTER_ALL = "all";

const SPLIT_LABELS: Record<string, string> = {
  train: "训练集",
  val: "验证集",
  test: "测试集",
  unlabeled: "未标注",
  unassigned: "未划分",
};

function toProjectImage(item: DatasetImageItem): ProjectImage {
  return {
    id: item.id,
    name: item.filename,
    previewUrl: item.preview_url ?? "",
    annotated: item.annotated ?? false,
  };
}

export function DatasetBrowseView({
  images,
  uploadHref,
  projectSlug,
}: {
  images: ProjectImage[];
  uploadHref: string;
  projectSlug?: string;
}) {
  const { t } = useTranslation("projects");
  const navigate = useNavigate();
  const dataset = useProjectDataset(projectSlug);
  const [searchQuery, setSearchQuery] = useState("");
  const [filenameFilter, setFilenameFilter] = useState("");
  const [sortBy, setSortBy] = useState<DatasetSortOption>("newest");
  const [showAnnotations, setShowAnnotationsState] = useState(true);
  const [viewMode, setViewMode] = useState<DatasetViewMode>("grid");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(50);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [previewImage, setPreviewImage] = useState<ProjectImage | null>(null);
  const [showSearchHelp, setShowSearchHelp] = useState(false);
  const [tagDialogOpen, setTagDialogOpen] = useState(false);
  const [splitDialogOpen, setSplitDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [splitFilter, setSplitFilter] = useState(FILTER_ALL);
  const [classFilter, setClassFilter] = useState(FILTER_ALL);
  const [tagFilter, setTagFilter] = useState(FILTER_ALL);
  const [facets, setFacets] = useState<DatasetBrowseFacets | null>(null);
  const [remoteImages, setRemoteImages] = useState<ProjectImage[] | null>(null);
  const [remoteTotal, setRemoteTotal] = useState<number | null>(null);
  const [remoteTotalPages, setRemoteTotalPages] = useState<number | null>(null);
  const [browseRevision, setBrowseRevision] = useState(0);
  const [browseError, setBrowseError] = useState(false);
  const [remoteAnnotationByImageId, setRemoteAnnotationByImageId] = useState<Record<string, unknown>>({});

  // 从后端加载用户偏好设置
  useEffect(() => {
    void (async () => {
      try {
        const value = await getPreference("dataset.showAnnotations");
        if (typeof value === "boolean") {
          setShowAnnotationsState(value);
        }
      } catch {
        // 忽略加载失败，使用默认值
      }
    })();
  }, []);

  // 保存showAnnotations设置到后端
  const setShowAnnotations = useCallback((value: boolean | ((prev: boolean) => boolean)) => {
    setShowAnnotationsState((prev) => {
      const next = typeof value === "function" ? value(prev) : value;
      void updatePreference("dataset.showAnnotations", next).catch(() => {
        // 忽略保存失败
      });
      return next;
    });
  }, []);

  useEffect(() => {
    if (!projectSlug) return;
    return subscribeDatasetBrowseRefresh(projectSlug, () => {
      setBrowseRevision((revision) => revision + 1);
    });
  }, [projectSlug]);

  useEffect(() => {
    if (!projectSlug) return;

    let cancelled = false;
    void (async () => {
      setBrowseError(false);
      try {
        const result = await browseDatasetImages(projectSlug, {
          projectSlug,
          q: searchQuery,
          filename: filenameFilter,
          split: splitFilter === FILTER_ALL ? undefined : splitFilter,
          tag: tagFilter === FILTER_ALL ? undefined : tagFilter,
          class: classFilter === FILTER_ALL ? undefined : classFilter,
          sort: sortBy,
          page,
          pageSize,
        });
        if (cancelled) return;
        setFacets(result.facets);
        setRemoteImages(result.images.map(toProjectImage));
        setRemoteTotal(result.pagination.total);
        setRemoteTotalPages(result.pagination.total_pages);
        setProjectServerImageTotal(projectSlug, result.pagination.total);
      } catch {
        if (!cancelled) {
          setBrowseError(true);
          setFacets(null);
          setRemoteImages(null);
          setRemoteTotal(null);
          setRemoteTotalPages(null);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    projectSlug,
    searchQuery,
    filenameFilter,
    splitFilter,
    classFilter,
    tagFilter,
    sortBy,
    page,
    pageSize,
    browseRevision,
  ]);

  // 上传流程先写入前端内存；后端 browse 为空时仍用本地 images，避免空列表覆盖已上传预览
  const useRemoteBrowse = Boolean(
    projectSlug &&
      remoteImages !== null &&
      ((remoteTotal ?? 0) > 0 || remoteImages.length > 0),
  );

  const handleExport = useCallback(() => {
    const exportData = {
      images: images.map((img) => ({
        id: img.id,
        name: img.name,
        annotated: img.annotated,
      })),
      exported_at: new Date().toISOString(),
      total_count: images.length,
    };
    downloadJsonFile(exportData, `dataset-export-${Date.now()}.json`);
    toast.success(t("datasetPage.export") + " - " + t("common:done", "完成"));
  }, [images, t]);

  const handleTrainModel = useCallback(() => {
    if (projectSlug) {
      void navigate(`/projects/${projectSlug}/train`);
    } else {
      toast.info(t("datasetPage.trainModel") + " - 请先进入项目页面");
    }
  }, [projectSlug, navigate, t]);

  const handleMarkEmpty = useCallback(async () => {
    if (selectedIds.size === 0 || !projectSlug) return;
    try {
      const imageIds = Array.from(selectedIds);
      await bulkMarkEmpty(projectSlug, imageIds, true, projectSlug);
      toast.success(`已标记 ${selectedIds.size} 张图片为空图`);
      setSelectedIds(new Set());
    } catch {
      toast.error("标记失败，请重试");
    }
  }, [selectedIds, projectSlug]);

  const handleBulkAction = useCallback(
    (action: string) => {
      if (selectedIds.size === 0) return;
      switch (action) {
        case "addTags":
          setTagDialogOpen(true);
          break;
        case "reassign":
          // 重新分配标注 - 清除现有标注任务
          toast.info("重新分配标注 - 功能开发中");
          break;
        case "markNull":
          // 标记为空图
          void handleMarkEmpty();
          break;
        case "changeSplit":
          setSplitDialogOpen(true);
          break;
        case "delete":
          setDeleteDialogOpen(true);
          break;
        default:
          toast.info(`${action} - 功能开发中`);
      }
    },
    [selectedIds, handleMarkEmpty],
  );

  const handleTagConfirm = useCallback(
    async (tags: string[], mode: "add" | "replace" | "remove") => {
      if (selectedIds.size === 0 || !projectSlug) return;
      try {
        const imageIds = Array.from(selectedIds);
        await bulkUpdateTags(projectSlug, imageIds, tags, mode, projectSlug);
        toast.success(`已更新 ${selectedIds.size} 张图片的标签`);
        setSelectedIds(new Set());
        setTagDialogOpen(false);
        setBrowseRevision((n) => n + 1);
      } catch {
        toast.error("更新标签失败，请重试");
      }
    },
    [selectedIds, projectSlug],
  );

  const handleSplitConfirm = useCallback(
    async (split: "train" | "val" | "test" | "unlabeled") => {
      if (selectedIds.size === 0 || !projectSlug) return;
      try {
        const imageIds = Array.from(selectedIds);
        await bulkUpdateSplit(projectSlug, imageIds, split, projectSlug);
        toast.success(`已将 ${selectedIds.size} 张图片划分为 ${split}`);
        setSelectedIds(new Set());
        setSplitDialogOpen(false);
        setBrowseRevision((n) => n + 1);
      } catch {
        toast.error("划分失败，请重试");
      }
    },
    [selectedIds, projectSlug],
  );

  const handleDeleteConfirm = useCallback(async () => {
    if (selectedIds.size === 0 || !projectSlug) return;
    const imageIds = Array.from(selectedIds);

    // 先本地删除（上传流程可能尚未同步后端 ID）
    const removed = removeImagesFromProject(projectSlug, imageIds);
    if (removed === 0) {
      toast.error("删除失败，请重试");
      return;
    }

    setSelectedIds(new Set());
    setDeleteDialogOpen(false);
    toast.success(`已删除 ${removed} 张图片`);

    // 再尝试同步后端（无对应记录时不影响 UI）
    try {
      await bulkDeleteImages(projectSlug, imageIds, projectSlug);
    } catch {
      // 忽略：图片可能仅存于前端内存
    }
  }, [selectedIds, projectSlug]);

  const bulkActions = useMemo(
    () => [
      { icon: "fa-tag", label: t("datasetPage.bulkAddTags"), action: "addTags" },
      { icon: "fa-send-back", label: t("datasetPage.bulkReassign"), action: "reassign" },
      { icon: "fa-empty-set", label: t("datasetPage.bulkMarkNull"), action: "markNull" },
      { icon: "fa-columns", label: t("datasetPage.bulkChangeSplit"), action: "changeSplit" },
      { icon: "fa-file-times", label: t("datasetPage.bulkDelete"), action: "delete" },
    ],
    [t],
  );

  const localFilteredImages = useMemo(
    () => filterDatasetImages(images, { searchQuery, filenameFilter, sortBy }),
    [images, searchQuery, filenameFilter, sortBy],
  );

  const filteredImages = useRemoteBrowse ? remoteImages! : localFilteredImages;
  const imageCount = useRemoteBrowse
    ? (remoteTotal ?? facets?.total_images ?? 0)
    : images.length;
  const filteredCount = useRemoteBrowse ? (remoteTotal ?? 0) : localFilteredImages.length;
  const showBrowseLoading = Boolean(projectSlug && remoteImages === null && images.length === 0 && !browseError);
  const showEmptyDataset = !showBrowseLoading && !browseError && imageCount === 0;

  const totalPages = useRemoteBrowse
    ? Math.max(1, remoteTotalPages ?? 1)
    : Math.max(1, Math.ceil(localFilteredImages.length / pageSize));
  const safePage = Math.min(page, totalPages);

  const pageImages = useMemo(
    () => (useRemoteBrowse ? filteredImages : paginateImages(localFilteredImages, safePage, pageSize)),
    [useRemoteBrowse, filteredImages, localFilteredImages, safePage, pageSize],
  );

  const pageImageIdsKey = useMemo(
    () => pageImages.map((img) => img.id).join(","),
    [pageImages],
  );

  useEffect(() => {
    if (!showAnnotations || !projectSlug) return;

    const ids = pageImageIdsKey ? pageImageIdsKey.split(",") : [];
    if (ids.length === 0) return;

    let cancelled = false;
    void queryDatasetAnnotations(projectSlug, ids, projectSlug)
      .then((remote) => {
        if (!cancelled) setRemoteAnnotationByImageId(remote);
      })
      .catch(() => {
        if (!cancelled) setRemoteAnnotationByImageId({});
      });

    return () => {
      cancelled = true;
    };
  }, [showAnnotations, projectSlug, pageImageIdsKey, browseRevision]);

  const annotationByImageId = useMemo(() => {
    if (!showAnnotations) return {};
    const ids = pageImageIdsKey ? pageImageIdsKey.split(",") : [];
    const merged: Record<string, unknown> = { ...remoteAnnotationByImageId };
    for (const id of ids) {
      const local = dataset.annotationsByImageId[id];
      if (!local) continue;
      if (Array.isArray(local)) {
        if (local.length > 0) merged[id] = local;
      } else {
        merged[id] = local;
      }
    }
    return merged;
  }, [showAnnotations, pageImageIdsKey, remoteAnnotationByImageId, dataset.annotationsByImageId]);

  const splitOptions = useMemo(() => {
    const fromFacets =
      facets?.splits.map((item) => ({
        value: item.value ?? "unassigned",
        label: `${SPLIT_LABELS[item.value ?? "unassigned"] ?? item.value} (${item.count})`,
      })) ?? [];
    return [{ value: FILTER_ALL, label: "全部" }, ...fromFacets];
  }, [facets]);

  const classOptions = useMemo(
    () => [
      { value: FILTER_ALL, label: "全部" },
      ...(facets?.classes.map((name) => ({ value: name, label: name })) ?? []),
    ],
    [facets],
  );

  const tagOptions = useMemo(
    () => [
      { value: FILTER_ALL, label: "全部" },
      ...(facets?.tags.map((name) => ({ value: name, label: name })) ?? []),
    ],
    [facets],
  );

  const allPageSelected =
    pageImages.length > 0 && pageImages.every((img) => selectedIds.has(img.id));

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleSelectAllOnPage() {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allPageSelected) {
        for (const img of pageImages) next.delete(img.id);
      } else {
        for (const img of pageImages) next.add(img.id);
      }
      return next;
    });
  }

  return (
    <div className="m3-dataset-browse">
      <div className="shrink-0 px-6 pb-2 pt-4" />

      <div className="m3-dataset-header-bar">
        <div className="w-full max-w-5xl py-6 sm:py-7">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 pt-1">
            <div className="flex flex-row items-center gap-2.5 pt-1">
              <i className="far fa-images text-xl text-foreground" aria-hidden />
              <h1 className="m-0 text-2xl font-semibold text-foreground">{t("datasetPage.title")}</h1>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                className="relative gap-1.5 px-2 text-[11px] shadow-none"
                title={t("datasetPage.howToSearch")}
                onClick={() => setShowSearchHelp((v) => !v)}
              >
                <i className="far fa-info-circle" aria-hidden />
                {t("datasetPage.howToSearch")}
              </Button>
              {showSearchHelp ? (
                <div className="absolute left-0 top-full z-50 mt-1 w-80 rounded-lg border border-[var(--outline-variant)] bg-card p-4 shadow-lg">
                  <p className="mb-2 text-sm font-medium">{t("datasetPage.howToSearch")}</p>
                  <ul className="list-disc space-y-1 pl-4 text-xs text-muted-foreground">
                    <li>输入文件名关键词搜索图片</li>
                    <li>使用筛选器按 Split/Classes/Tags 过滤</li>
                    <li>切换排序方式：最新/最早/名称</li>
                    <li>支持以图搜图查找相似图片</li>
                  </ul>
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    className="mt-2"
                    onClick={() => setShowSearchHelp(false)}
                  >
                    关闭
                  </Button>
                </div>
              ) : null}
            </div>
            <div className="flex flex-row flex-wrap items-center gap-2">
              <Button
                type="button"
                size="toolbar"
                className="gap-2"
                onClick={handleTrainModel}
              >
                <i className="far fa-bolt" aria-hidden />
                {t("datasetPage.trainModel")}
                <i className="fas fa-chevron-down text-xs" aria-hidden />
              </Button>
            </div>
          </div>
        </div>
      </div>

      <div className="flex h-full min-h-0 w-full flex-col px-4 sm:px-8">
        <div className="flex h-full min-h-0 flex-col overflow-hidden">
          <div className="m3-dataset-controls flex h-auto flex-col pb-2 pt-6">
            <div className="mx-auto flex w-full max-w-5xl flex-col gap-3.5">
              <div className="flex flex-col gap-3 pt-3">
                <div className="flex items-center">
                  <div className="flex h-9 w-full items-stretch gap-2">
                    <div className="h-full min-w-0 flex-1">
                      <InputSlot className="h-full">
                        <Input
                          type="search"
                          size="sm"
                          className="h-full pr-24 font-mono text-xs"
                          placeholder={t("datasetPage.searchPlaceholder")}
                          value={searchQuery}
                          onChange={(e) => {
                            setSearchQuery(e.target.value);
                            setPage(1);
                          }}
                        />
                        <InputAffix side="end" className="flex h-full items-center gap-1">
                          {searchQuery ? (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              className="size-8"
                              aria-label={t("datasetPage.clearSearch")}
                              onClick={() => {
                                setSearchQuery("");
                                setPage(1);
                              }}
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
                          >
                            <i className="far fa-search" aria-hidden />
                            {t("datasetPage.search")}
                          </Button>
                        </InputAffix>
                      </InputSlot>
                    </div>
                    <div className="flex h-full shrink-0">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        className="gap-2 shadow-none"
                        title={t("datasetPage.exportTitle")}
                        onClick={handleExport}
                        disabled={images.length === 0}
                      >
                        <i className="far fa-download" aria-hidden />
                        {t("datasetPage.export")}
                      </Button>
                    </div>
                  </div>
                </div>

                <div className="flex flex-row flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-row flex-wrap items-center gap-1.5">
                    <Input
                      className={cn(m3ToolbarInputClassName, "w-44")}
                      placeholder={t("datasetPage.filterFilename")}
                      value={filenameFilter}
                      onChange={(e) => {
                        setFilenameFilter(e.target.value);
                        setPage(1);
                      }}
                    />
                    <M3Select
                      value={splitFilter}
                      onValueChange={(v) => {
                        setSplitFilter(v);
                        setPage(1);
                      }}
                      aria-label={t("datasetPage.filterSplit")}
                      prefix={
                        splitFilter === FILTER_ALL ? (
                          <span className="text-muted-foreground">{t("datasetPage.filterSplit")}</span>
                        ) : undefined
                      }
                      options={splitOptions}
                      disabled={!projectSlug}
                    />
                    <M3Select
                      value={classFilter}
                      onValueChange={(v) => {
                        setClassFilter(v);
                        setPage(1);
                      }}
                      aria-label={t("datasetPage.filterClasses")}
                      prefix={
                        classFilter === FILTER_ALL ? (
                          <span className="text-muted-foreground">{t("datasetPage.filterClasses")}</span>
                        ) : undefined
                      }
                      options={classOptions}
                      disabled={!projectSlug}
                    />
                    <M3Select
                      value={tagFilter}
                      onValueChange={(v) => {
                        setTagFilter(v);
                        setPage(1);
                      }}
                      aria-label={t("datasetPage.filterTags")}
                      prefix={
                        tagFilter === FILTER_ALL ? (
                          <span className="text-muted-foreground">{t("datasetPage.filterTags")}</span>
                        ) : undefined
                      }
                      options={tagOptions}
                      disabled={!projectSlug}
                    />
                    <M3Select
                      value={sortBy}
                      onValueChange={(v) => setSortBy(v as DatasetSortOption)}
                      aria-label={t("datasetPage.sortBy")}
                      prefix={
                        <span className="text-muted-foreground">{t("datasetPage.sortBy")}</span>
                      }
                      options={SORT_VALUES.map((opt) => ({
                        value: opt,
                        label: projectSortLabel(opt),
                      }))}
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
                      {t("datasetPage.showAnnotations")}
                    </Button>
                    <SegmentedControl
                      size="icon"
                      value={viewMode}
                      onChange={(mode) => setViewMode(mode)}
                      items={[
                        {
                          value: "list",
                          ariaLabel: t("datasetPage.listView"),
                          icon: <i className="far fa-list-ul" aria-hidden />,
                        },
                        {
                          value: "grid",
                          ariaLabel: t("datasetPage.gridView"),
                          icon: <i className="far fa-th" aria-hidden />,
                        },
                      ]}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          <ScrollAreaFill
            id="imageGridContainer"
            className={cn(
              "relative mx-auto min-h-0 w-full max-w-5xl flex-1",
              showEmptyDataset && "project-empty-scroll",
            )}
          >
            {showBrowseLoading ? (
              <ul className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5 2xl:grid-cols-6">
                {Array.from({ length: 12 }, (_, i) => (
                  <li key={i}>
                    <Skeleton className="aspect-square w-full rounded-lg" />
                  </li>
                ))}
              </ul>
            ) : browseError ? (
              <div className="flex flex-col items-center gap-3 py-16 text-center">
                <p className="text-sm text-muted-foreground">加载数据集失败，请重试</p>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    setBrowseError(false);
                    setBrowseRevision((n) => n + 1);
                  }}
                >
                  重试
                </Button>
              </div>
            ) : showEmptyDataset ? (
              <ProjectNoImagesEmptyPanel
                uploadHref={uploadHref}
                titleKey="datasetPage.emptyTitle"
                descriptionKey="datasetPage.emptyDesc"
                buttonKey="datasetPage.uploadImages"
                iconClassName="far fa-images"
              />
            ) : filteredCount === 0 ? (
              <p className="py-16 text-center text-sm text-muted-foreground">{t("datasetPage.noSearchResults")}</p>
            ) : viewMode === "grid" ? (
              <ul
                data-test="searchResultsList"
                className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5 2xl:grid-cols-6"
                style={{ willChange: "contents" }}
              >
                {pageImages.map((img) => (
                  <DatasetImageCard
                    key={img.id}
                    image={img}
                    selected={selectedIds.has(img.id)}
                    showAnnotations={showAnnotations}
                    annotationData={annotationByImageId[img.id]}
                    onToggleSelect={() => toggleSelect(img.id)}
                    onPreview={() => setPreviewImage(img)}
                  />
                ))}
              </ul>
            ) : (
              <ul className="mb-8 flex flex-col gap-2">
                {pageImages.map((img) => (
                  <li
                    key={img.id}
                    className="flex items-center gap-3 rounded-md border border-[var(--outline-variant)] p-2"
                  >
                    <Checkbox
                      checked={selectedIds.has(img.id)}
                      onCheckedChange={() => toggleSelect(img.id)}
                      aria-label={img.name}
                    />
                    <DatasetAnnotationThumb
                      src={img.previewUrl}
                      annotationData={annotationByImageId[img.id]}
                      showAnnotations={showAnnotations}
                      fit="cover"
                      className="size-12 shrink-0 rounded"
                      onClick={() => setPreviewImage(img)}
                    />
                    <span className="min-w-0 flex-1 truncate text-sm">{img.name}</span>
                  </li>
                ))}
              </ul>
            )}
          </ScrollAreaFill>

          {imageCount > 0 ? (
            <>
              <div className="m3-dataset-selection-bar">
                <div className="flex flex-row flex-wrap items-center gap-3">
                  <label className="flex cursor-pointer select-none items-center">
                    <span className="relative flex size-6 items-center justify-center overflow-hidden rounded-md border border-[var(--outline-variant)] bg-card shadow-sm">
                      <i
                        className={cn(
                          "far fa-check text-xs",
                          allPageSelected ? "text-primary" : "text-muted-foreground",
                        )}
                        aria-hidden
                      />
                      <input
                        type="checkbox"
                        className="absolute inset-0 size-6 cursor-pointer opacity-0"
                        checked={allPageSelected}
                        onChange={toggleSelectAllOnPage}
                      />
                    </span>
                    <span className="cursor-pointer pl-2 text-sm text-muted-foreground">
                      {t("datasetPage.selectedCount", { count: selectedIds.size })}
                    </span>
                  </label>
                  <div className="flex flex-row flex-wrap items-center gap-2">
                    {bulkActions.map(({ icon, label, action }) => (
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

      {previewImage ? (
        <BatchImagePreviewLightbox
          image={previewImage}
          showAnnotations={showAnnotations}
          annotationData={annotationByImageId[previewImage.id]}
          onClose={() => setPreviewImage(null)}
        />
      ) : null}

      <BulkTagDialog
        open={tagDialogOpen}
        onOpenChange={setTagDialogOpen}
        selectedCount={selectedIds.size}
        onConfirm={handleTagConfirm}
      />

      <BulkSplitDialog
        open={splitDialogOpen}
        onOpenChange={setSplitDialogOpen}
        selectedCount={selectedIds.size}
        onConfirm={handleSplitConfirm}
      />

      <BulkDeleteDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        selectedCount={selectedIds.size}
        onConfirm={handleDeleteConfirm}
      />
    </div>
  );
}
