import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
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
import type { ProjectImage } from "./projectDatasetStore";
import { DatasetImageCard } from "../dataset/DatasetImageCard";
import { DatasetAnnotationThumb } from "../dataset/DatasetAnnotationThumb";
import "../dataset/project-dataset-browse.css";
import { BatchImagePreviewLightbox } from "../annotate/BatchImagePreviewLightbox";
import { BulkTagDialog } from "../dataset/BulkTagDialog";
import { BulkSplitDialog } from "../dataset/BulkSplitDialog";
import { BulkDeleteDialog } from "../dataset/BulkDeleteDialog";
import { ProjectNoImagesEmptyPanel } from "./ProjectNoImagesEmptyPanel";
import { projectSortLabel } from "./projectI18nUtils";
import type { DatasetSortOption } from "../dataset/datasetBrowseUtils";
import { formatPageRange } from "../dataset/datasetBrowseUtils";
import type { ImageBrowseActions, ImageBrowseState } from "./useImageBrowse";
import { PAGE_SIZE_OPTIONS, SORT_VALUES } from "./useImageBrowse";

export interface FilterOption {
  value: string;
  label: string;
}

export interface ImageBrowseLayoutProps {
  // 数据
  images: ProjectImage[];
  filteredImages: ProjectImage[];
  pageImages: ProjectImage[];
  totalCount: number;
  filteredCount: number;
  totalPages: number;
  safePage: number;
  annotationByImageId: Record<string, unknown>;

  // 状态
  state: ImageBrowseState;
  actions: ImageBrowseActions;

  // 配置
  splitOptions: FilterOption[];
  classOptions?: FilterOption[];
  tagOptions?: FilterOption[];
  bulkActions: Array<{ icon: string; label: string; action: string }>;

  // 回调
  onExport: () => void;
  onBulkAction: (action: string) => void;
  onTagConfirm: (tags: string[], mode: "add" | "replace" | "remove") => Promise<void>;
  onSplitConfirm: (split: "train" | "val" | "test" | "unlabeled") => Promise<void>;
  onDeleteConfirm: () => Promise<void>;
  onTrainModel?: () => void;

  // 加载状态
  loading?: boolean;
  error?: boolean;
  onRetry?: () => void;

  // 上传链接
  uploadHref?: string;

  // 额外的筛选器
  extraFilters?: React.ReactNode;

  // 自定义类名
  className?: string;

  // 选择键（默认 img.id，资产库使用 projectSlug:id）
  getItemKey?: (img: ProjectImage) => string;

  // 列表视图额外内容（如项目名称）
  renderListExtra?: (img: ProjectImage) => React.ReactNode;

  // 显式触发搜索（Enter / 搜索按钮）
  onSearchSubmit?: () => void;

  // 是否显示划分对话框（资产库不需要）
  showSplitDialog?: boolean;
}

export function ImageBrowseLayout({
  images,
  filteredImages,
  pageImages,
  totalCount,
  filteredCount,
  totalPages,
  safePage,
  annotationByImageId,
  state,
  actions,
  splitOptions,
  classOptions,
  tagOptions,
  bulkActions,
  onExport,
  onBulkAction,
  onTagConfirm,
  onSplitConfirm,
  onDeleteConfirm,
  onTrainModel,
  loading = false,
  error = false,
  onRetry,
  uploadHref,
  extraFilters,
  className,
  getItemKey,
  renderListExtra,
  onSearchSubmit,
  showSplitDialog = true,
}: ImageBrowseLayoutProps) {
  const { t } = useTranslation("projects");
  const [showSearchHelp, setShowSearchHelp] = useState(false);
  const [selectAllLoading, setSelectAllLoading] = useState(false);

  const itemKey = useMemo(
    () => getItemKey ?? ((img: ProjectImage) => img.id),
    [getItemKey],
  );

  const {
    searchQuery,
    filenameFilter,
    sortBy,
    showAnnotations,
    viewMode,
    page,
    pageSize,
    selectedIds,
    previewImage,
    tagDialogOpen,
    splitDialogOpen,
    deleteDialogOpen,
  } = state;

  const {
    setSearchQuery,
    setFilenameFilter,
    setSortBy,
    setShowAnnotations,
    setViewMode,
    setPage,
    setPageSize,
    setSelectedIds,
    setPreviewImage,
    setTagDialogOpen,
    setSplitDialogOpen,
    setDeleteDialogOpen,
    toggleSelect,
  } = actions;

  const allFilteredSelected =
    filteredCount > 0 && filteredImages.every((img) => selectedIds.has(itemKey(img)));

  const toggleSelectAll = useCallback(() => {
    if (allFilteredSelected) {
      setSelectedIds(new Set());
      return;
    }
    setSelectAllLoading(true);
    try {
      const ids = filteredImages.map((img) => itemKey(img));
      setSelectedIds(new Set(ids));
    } catch {
      toast.error("获取图片列表失败，请重试");
    } finally {
      setSelectAllLoading(false);
    }
  }, [allFilteredSelected, filteredImages, itemKey, setSelectedIds]);

  const showEmptyDataset = !loading && !error && totalCount === 0;
  const showNoResults = !loading && !error && totalCount > 0 && filteredCount === 0;

  // 分页/筛选变化时关闭预览，避免大图残留在列表层
  useEffect(() => {
    setPreviewImage(null);
  }, [
    page,
    pageSize,
    searchQuery,
    filenameFilter,
    sortBy,
    viewMode,
    state.splitFilter,
    state.classFilter,
    state.tagFilter,
    setPreviewImage,
  ]);

  return (
    <div className={cn("m3-dataset-browse", className)}>
      {/* 头部区域 */}
      <div className="shrink-0 px-6 pb-2 pt-4" />

      <div className="m3-dataset-header-bar">
        <div className="w-full max-w-5xl py-6 sm:py-7">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 pt-1">
            <div className="flex flex-row items-center gap-2.5 pt-1">
              <i className="far fa-images text-xl text-foreground" aria-hidden />
              <h1 className="m-0 text-2xl font-semibold tracking-tight text-foreground">{t("datasetPage.title")}</h1>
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
              {onTrainModel && (
                <Button
                  type="button"
                  size="toolbar"
                  className="gap-2"
                  onClick={onTrainModel}
                >
                  <i className="far fa-bolt" aria-hidden />
                  {t("datasetPage.trainModel")}
                  <i className="fas fa-chevron-down text-xs" aria-hidden />
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 控制区域 */}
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
                          placeholder={t("datasetPage.searchPlaceholder")}
                          value={searchQuery}
                          onChange={(e) => {
                            setSearchQuery(e.target.value);
                            setPage(1);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") onSearchSubmit?.();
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
                            onClick={() => onSearchSubmit?.()}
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
                        onClick={onExport}
                        disabled={images.length === 0}
                      >
                        <i className="far fa-download" aria-hidden />
                        {t("datasetPage.export")}
                      </Button>
                    </div>
                  </div>
                </div>

                {/* 筛选器行 */}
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
                      value={state.splitFilter ?? "all"}
                      onValueChange={(v) => {
                        actions.setSplitFilter?.(v);
                        setPage(1);
                      }}
                      aria-label={t("datasetPage.filterSplit")}
                      prefix={<span className="text-muted-foreground">{t("datasetPage.filterSplit")}：</span>}
                      options={splitOptions}
                    />
                    {classOptions && (
                      <M3Select
                        value={state.classFilter ?? "all"}
                        onValueChange={(v) => {
                          actions.setClassFilter?.(v);
                          setPage(1);
                        }}
                        aria-label={t("datasetPage.filterClasses")}
                        prefix={<span className="text-muted-foreground">{t("datasetPage.filterClasses")}：</span>}
                        options={classOptions}
                      />
                    )}
                    {tagOptions && (
                      <M3Select
                        value={state.tagFilter ?? "all"}
                        onValueChange={(v) => {
                          actions.setTagFilter?.(v);
                          setPage(1);
                        }}
                        aria-label={t("datasetPage.filterTags")}
                        prefix={<span className="text-muted-foreground">{t("datasetPage.filterTags")}：</span>}
                        options={tagOptions}
                      />
                    )}
                    <M3Select
                      value={sortBy}
                      onValueChange={(v) => setSortBy(v as DatasetSortOption)}
                      aria-label={t("datasetPage.sortBy")}
                      prefix={<span className="text-muted-foreground">{t("datasetPage.sortBy")}：</span>}
                      options={SORT_VALUES.map((opt) => ({
                        value: opt,
                        label: projectSortLabel(opt),
                      }))}
                    />
                    {extraFilters}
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

          {/* 图片网格/列表 */}
          <ScrollAreaFill
            id="imageGridContainer"
            className={cn(
              "relative mx-auto min-h-0 w-full max-w-5xl flex-1 overflow-x-hidden",
              showEmptyDataset && "project-empty-scroll",
            )}
          >
            {loading ? (
              <ul className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5 2xl:grid-cols-6">
                {Array.from({ length: 12 }, (_, i) => (
                  <li key={i}>
                    <Skeleton className="aspect-square w-full rounded-lg" />
                  </li>
                ))}
              </ul>
            ) : error ? (
              <div className="flex flex-col items-center gap-3 py-16 text-center">
                <p className="text-sm text-muted-foreground">加载数据集失败，请重试</p>
                {onRetry && (
                  <Button type="button" size="sm" onClick={onRetry}>
                    重试
                  </Button>
                )}
              </div>
            ) : showEmptyDataset ? (
              <ProjectNoImagesEmptyPanel
                uploadHref={uploadHref ?? "/projects/create"}
                titleKey="datasetPage.emptyTitle"
                descriptionKey="datasetPage.emptyDesc"
                buttonKey="datasetPage.uploadImages"
                iconClassName="far fa-images"
              />
            ) : showNoResults ? (
              <p className="py-16 text-center text-sm text-muted-foreground">{t("datasetPage.noSearchResults")}</p>
            ) : viewMode === "grid" ? (
              <ul
                data-test="searchResultsList"
                className="m3-dataset-results-grid"
              >
                {pageImages.map((img) => {
                  const key = itemKey(img);
                  return (
                    <DatasetImageCard
                      key={key}
                      image={img}
                      selected={selectedIds.has(key)}
                      showAnnotations={showAnnotations}
                      annotationData={annotationByImageId[key] ?? annotationByImageId[img.id]}
                      onToggleSelect={() => toggleSelect(key)}
                      onPreview={() => setPreviewImage(img)}
                    />
                  );
                })}
              </ul>
            ) : (
              <ul className="mb-8 flex flex-col gap-2">
                {pageImages.map((img) => {
                  const key = itemKey(img);
                  return (
                    <li
                      key={key}
                      className="flex items-center gap-3 rounded-md border border-[var(--outline-variant)] p-2"
                    >
                      <Checkbox
                        checked={selectedIds.has(key)}
                        onCheckedChange={() => toggleSelect(key)}
                        aria-label={img.name}
                      />
                      <DatasetAnnotationThumb
                        src={img.previewUrl}
                        annotationData={annotationByImageId[key] ?? annotationByImageId[img.id]}
                        showAnnotations={showAnnotations}
                        fit="cover"
                        className="size-12 shrink-0 rounded"
                        onClick={() => setPreviewImage(img)}
                      />
                      <div className="min-w-0 flex-1">
                        <span className="truncate text-sm">{img.name}</span>
                        {renderListExtra?.(img)}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </ScrollAreaFill>

          {/* 选择栏和分页 */}
          {totalCount > 0 ? (
            <>
              <div className="m3-dataset-selection-bar">
                <div className="flex flex-row flex-wrap items-center gap-3">
                  <label className="flex cursor-pointer select-none items-center">
                    <span className="relative flex size-6 items-center justify-center overflow-hidden rounded-md border border-[var(--outline-variant)] bg-card shadow-sm">
                      <i
                        className={cn(
                          "far fa-check text-xs",
                          allFilteredSelected ? "text-primary" : "text-muted-foreground",
                          selectAllLoading && "opacity-50",
                        )}
                        aria-hidden
                      />
                      <input
                        type="checkbox"
                        className="absolute inset-0 size-6 cursor-pointer opacity-0 disabled:cursor-wait"
                        checked={allFilteredSelected}
                        disabled={selectAllLoading || filteredCount === 0}
                        onChange={() => {
                          void toggleSelectAll();
                        }}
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
                        onClick={() => onBulkAction(action)}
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
          annotationData={
            annotationByImageId[itemKey(previewImage)] ?? annotationByImageId[previewImage.id]
          }
          onClose={() => setPreviewImage(null)}
        />
      ) : null}

      <BulkTagDialog
        open={tagDialogOpen}
        onOpenChange={setTagDialogOpen}
        selectedCount={selectedIds.size}
        onConfirm={onTagConfirm}
      />

      {showSplitDialog ? (
        <BulkSplitDialog
          open={splitDialogOpen}
          onOpenChange={setSplitDialogOpen}
          selectedCount={selectedIds.size}
          onConfirm={onSplitConfirm}
        />
      ) : null}

      <BulkDeleteDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        selectedCount={selectedIds.size}
        onConfirm={onDeleteConfirm}
      />
    </div>
  );
}
