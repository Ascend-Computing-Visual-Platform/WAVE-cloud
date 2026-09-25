import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Checkbox } from "@/components/ui/checkbox";
import { Input, InputAffix, InputSlot } from "@/components/ui/input";
import { M3Select } from "@/components/ui/select";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ProjectPageHeader } from "./ProjectPageHeader";
import { ScrollAreaFill } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { emptyStateClass } from "@/lib/m3Classes";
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
  /** 提供后，导出按钮变为「JSON 标注 / XML 标注 (VOC)」下拉菜单 */
  onExportAnnotations?: (format: "json" | "xml") => Promise<void>;
  onBulkAction: (action: string) => void;
  onTagConfirm: (tags: string[], mode: "add" | "replace" | "remove") => Promise<void>;
  onSplitConfirm: (split: "train" | "val" | "test" | "unlabeled") => Promise<void>;
  onDeleteConfirm: () => Promise<void>;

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

  /** 是否显示顶部标题栏（嵌入场景应设为 false） */
  showHeader?: boolean;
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
  onExportAnnotations,
  onBulkAction,
  onTagConfirm,
  onSplitConfirm,
  onDeleteConfirm,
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
  showHeader = true,
}: ImageBrowseLayoutProps) {
  const { t } = useTranslation("projects");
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

  const [filterSheetOpen, setFilterSheetOpen] = useState(false);

  const hasActiveFilters = state.splitFilter !== "all" || state.classFilter !== "all" || state.tagFilter !== "all";

  const activeFilterCount = [state.splitFilter, state.classFilter, state.tagFilter].filter(
    (v) => v && v !== "all",
  ).length;

  return (
    <div className={cn("flex h-full min-h-0 flex-col", className)}>
      {showHeader && (
        <ProjectPageHeader icon="far fa-images" title={t("datasetPage.title")} />
      )}

      {/* 控制栏 */}
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-[var(--divider)] px-4 py-3 md:px-6">
        <InputSlot className="h-9 min-w-0 flex-1 sm:max-w-sm">
          <i className="far fa-search pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground" aria-hidden />
          <Input
            type="search"
            size="sm"
            className="pl-9"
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
                size="icon-xs"
                aria-label={t("datasetPage.clearSearch")}
                onClick={() => {
                  setSearchQuery("");
                  setPage(1);
                }}
              >
                <i className="far fa-times" aria-hidden />
              </Button>
            ) : null}
          </InputAffix>
        </InputSlot>

        <Button
          type="button"
          variant={hasActiveFilters ? "default" : "secondary"}
          size="sm"
          className="gap-1.5"
          onClick={() => setFilterSheetOpen(true)}
        >
          <i className="far fa-sliders text-xs" aria-hidden />
          筛选
          {activeFilterCount > 0 && (
            <span className="rounded-full bg-primary-foreground/20 px-1.5 py-0.5 text-[10px] font-medium">
              {activeFilterCount}
            </span>
          )}
        </Button>

        {onExportAnnotations ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className={cn(
                  "gap-1.5",
                  selectedIds.size > 0 && "wave-export-trigger--active",
                )}
                title={t("datasetPage.exportTitle")}
                disabled={images.length === 0}
              >
                <i className="far fa-download text-xs" aria-hidden />
                {t("datasetPage.export")}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                onSelect={() => {
                  void onExportAnnotations("json");
                }}
              >
                {t("datasetPage.exportJsonAnnotations")}
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() => {
                  void onExportAnnotations("xml");
                }}
              >
                {t("datasetPage.exportXmlVoc")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="gap-1.5"
            title={t("datasetPage.exportTitle")}
            onClick={onExport}
            disabled={images.length === 0}
          >
            <i className="far fa-download text-xs" aria-hidden />
            {t("datasetPage.export")}
          </Button>
        )}

        {extraFilters}

        <div className="ml-auto flex items-center gap-2">
          <Button
            type="button"
            variant={showAnnotations ? "default" : "outline"}
            size="sm"
            className="gap-1.5"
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

      {/* 筛选抽屉 */}
      <Sheet open={filterSheetOpen} onOpenChange={setFilterSheetOpen}>
        <SheetContent side="right">
          <SheetHeader>
            <SheetTitle className="text-base font-semibold">筛选</SheetTitle>
          </SheetHeader>
          <div className="flex flex-col gap-3 px-4 pb-4">
            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-muted-foreground">{t("datasetPage.filterFilename")}</span>
              <Input
                value={filenameFilter}
                onChange={(e) => {
                  setFilenameFilter(e.target.value);
                  setPage(1);
                }}
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-muted-foreground">{t("datasetPage.filterSplit")}</span>
              <M3Select
                value={state.splitFilter ?? "all"}
                onValueChange={(v) => {
                  actions.setSplitFilter?.(v);
                  setPage(1);
                }}
                options={splitOptions}
              />
            </label>
            {classOptions && (
              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-muted-foreground">{t("datasetPage.filterClasses")}</span>
                <M3Select
                  value={state.classFilter ?? "all"}
                  onValueChange={(v) => {
                    actions.setClassFilter?.(v);
                    setPage(1);
                  }}
                  options={classOptions}
                />
              </label>
            )}
            {tagOptions && (
              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-muted-foreground">{t("datasetPage.filterTags")}</span>
                <M3Select
                  value={state.tagFilter ?? "all"}
                  onValueChange={(v) => {
                    actions.setTagFilter?.(v);
                    setPage(1);
                  }}
                  options={tagOptions}
                />
              </label>
            )}
            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-muted-foreground">{t("datasetPage.sortBy")}</span>
              <M3Select
                value={sortBy}
                onValueChange={(v) => setSortBy(v as DatasetSortOption)}
                options={SORT_VALUES.map((opt) => ({
                  value: opt,
                  label: projectSortLabel(opt),
                }))}
              />
            </label>
          </div>
        </SheetContent>
      </Sheet>

      {/* 图片网格/列表 */}
      <ScrollAreaFill
        id="imageGridContainer"
        className={cn(
          "relative min-h-0 w-full flex-1",
          showEmptyDataset && "project-empty-scroll",
        )}
      >
        {loading ? (
          <ul className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5 2xl:grid-cols-6 px-4 md:px-6">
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
          <div className={emptyStateClass}>
            <p className="text-sm text-muted-foreground">{t("datasetPage.noSearchResults")}</p>
          </div>
        ) : viewMode === "grid" ? (
          <ul data-test="searchResultsList" className="m3-dataset-results-grid px-4 md:px-6">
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
          <ul className="mb-8 flex flex-col gap-2 px-4 md:px-6">
            {pageImages.map((img) => {
              const key = itemKey(img);
              return (
                <li
                  key={key}
                  className="flex items-center gap-3 rounded-xl px-3 py-2.5 transition-colors hover:bg-[var(--state-hover)]"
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

      {/* 选择栏 + 分页 */}
      {totalCount > 0 ? (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[var(--divider)] bg-background px-4 py-2 md:px-6">
          <div className="flex items-center gap-3">
            <label className="flex cursor-pointer select-none items-center gap-2">
              <span className="relative flex size-6 items-center justify-center">
                <Checkbox
                  checked={allFilteredSelected}
                  disabled={selectAllLoading || filteredCount === 0}
                  onCheckedChange={() => { void toggleSelectAll(); }}
                />
              </span>
              <span className="text-sm text-muted-foreground">
                {t("datasetPage.selectedCount", { count: selectedIds.size })}
              </span>
            </label>
            <div className="flex items-center gap-1">
              {bulkActions.map(({ icon, label, action }) => (
                <Button
                  key={label}
                  type="button"
                  variant="secondary"
                  size="xs"
                  className="gap-1.5"
                  disabled={selectedIds.size === 0}
                  onClick={() => onBulkAction(action)}
                >
                  <i className={cn("far", icon)} aria-hidden />
                  {label}
                </Button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1">
              <span className="text-xs text-muted-foreground">{t("datasetPage.imagesPerPage")}</span>
              <M3Select
                value={String(pageSize)}
                onValueChange={(v) => {
                  setPageSize(Number(v));
                  setPage(1);
                }}
                compact
                triggerClassName="h-7 text-xs"
                options={PAGE_SIZE_OPTIONS.map((n) => ({
                  value: String(n),
                  label: String(n),
                }))}
              />
            </div>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="secondary"
                size="icon-xs"
                className="size-7 rounded-full"
                disabled={safePage <= 1}
                aria-label={t("datasetPage.previousPage")}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <i className="far fa-chevron-left text-[10px]" aria-hidden />
              </Button>
              <span className="flex shrink-0 items-center whitespace-nowrap px-2 text-xs text-muted-foreground">
                <span className="mr-0.5 font-semibold text-foreground">
                  {formatPageRange(safePage, pageSize, filteredCount)}
                </span>
                {t("datasetPage.pageOf", { total: filteredCount })}
              </span>
              <Button
                type="button"
                variant="secondary"
                size="icon-xs"
                className="size-7 rounded-full"
                disabled={safePage >= totalPages}
                aria-label={t("datasetPage.nextPage")}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                <i className="far fa-chevron-right text-[10px]" aria-hidden />
              </Button>
            </div>
          </div>
        </div>
      ) : null}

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
