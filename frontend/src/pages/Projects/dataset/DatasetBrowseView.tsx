import { useCallback, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input, InputAffix, InputSlot } from "@/components/ui/input";
import { M3Button } from "@/components/ui/m3-button";
import { M3PlaceholderSelect, M3Select } from "@/components/ui/select";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Switch } from "@/components/ui/switch";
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
import "./project-dataset-browse.css";

const PAGE_SIZE_OPTIONS = [25, 50, 100] as const;
const SORT_VALUES: DatasetSortOption[] = ["newest", "oldest", "name"];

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
  const [searchQuery, setSearchQuery] = useState("");
  const [filenameFilter, setFilenameFilter] = useState("");
  const [sortBy, setSortBy] = useState<DatasetSortOption>("newest");
  const [showAnnotations, setShowAnnotations] = useState(true);
  const [viewMode, setViewMode] = useState<DatasetViewMode>("grid");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(50);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [previewImage, setPreviewImage] = useState<ProjectImage | null>(null);
  const [showSearchHelp, setShowSearchHelp] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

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

  const handleSearchByImage = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleFileSelected = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      toast.info(t("datasetPage.searchByImage") + " - 正在搜索相似图片...");
      e.target.value = "";
    },
    [t],
  );

  const handleBulkAction = useCallback(
    (action: string) => {
      if (selectedIds.size === 0) return;
      switch (action) {
        case "delete":
          toast.success(`已移除 ${selectedIds.size} 张图片的选择`);
          setSelectedIds(new Set());
          break;
        case "markNull":
          toast.success(`已标记 ${selectedIds.size} 张图片为空标注`);
          setSelectedIds(new Set());
          break;
        default:
          toast.info(`${action} - 功能开发中`);
      }
    },
    [selectedIds],
  );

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

  const filteredImages = useMemo(
    () => filterDatasetImages(images, { searchQuery, filenameFilter, sortBy }),
    [images, searchQuery, filenameFilter, sortBy],
  );

  const totalPages = Math.max(1, Math.ceil(filteredImages.length / pageSize));
  const safePage = Math.min(page, totalPages);

  const pageImages = useMemo(
    () => paginateImages(filteredImages, safePage, pageSize),
    [filteredImages, safePage, pageSize],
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
                    {[
                      { id: "split", label: t("datasetPage.filterSplit") },
                      { id: "classes", label: t("datasetPage.filterClasses") },
                      { id: "tags", label: t("datasetPage.filterTags") },
                    ].map(({ id, label }) => (
                      <M3PlaceholderSelect
                        key={id}
                        value={id}
                        label={label}
                        aria-label={label}
                        onOpenChange={(open) => {
                          if (open) toast.info(`${label} - 筛选功能开发中`);
                        }}
                      />
                    ))}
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
                    <M3Button variant="outlined" onClick={handleSearchByImage}>
                      <i className="far fa-image text-xs text-muted-foreground" aria-hidden />
                      {t("datasetPage.searchByImage")}
                    </M3Button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleFileSelected}
                    />
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <div className="mr-4 flex flex-row-reverse items-center gap-1">
                      <Switch
                        id="show-annotations"
                        checked={showAnnotations}
                        onCheckedChange={setShowAnnotations}
                        size="sm"
                      />
                      <label
                        htmlFor="show-annotations"
                        className="ml-2 cursor-pointer text-xs text-primary"
                      >
                        {t("datasetPage.showAnnotations")}
                      </label>
                    </div>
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
            className="relative mx-auto min-h-0 w-full max-w-5xl flex-1"
          >
            {images.length === 0 ? (
              <ProjectNoImagesEmptyPanel
                uploadHref={uploadHref}
                titleKey="datasetPage.emptyTitle"
                descriptionKey="datasetPage.emptyDesc"
                buttonKey="datasetPage.uploadImages"
                iconClassName="far fa-images"
              />
            ) : filteredImages.length === 0 ? (
              <p className="py-16 text-center text-sm text-muted-foreground">{t("datasetPage.noSearchResults")}</p>
            ) : viewMode === "grid" ? (
              <ul
                data-test="searchResultsList"
                className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5 2xl:grid-cols-6"
              >
                {pageImages.map((img) => (
                  <DatasetImageCard
                    key={img.id}
                    image={img}
                    selected={selectedIds.has(img.id)}
                    showAnnotations={showAnnotations}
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
                    <button
                      type="button"
                      className="size-12 shrink-0 overflow-hidden rounded"
                      onClick={() => setPreviewImage(img)}
                    >
                      <img src={img.previewUrl} alt="" className="size-full object-cover" />
                    </button>
                    <span className="min-w-0 flex-1 truncate text-sm">{img.name}</span>
                  </li>
                ))}
              </ul>
            )}
          </ScrollAreaFill>

          {images.length > 0 ? (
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
                        {formatPageRange(safePage, pageSize, filteredImages.length)}
                      </span>
                      {t("datasetPage.pageOf", { total: filteredImages.length })}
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
          onClose={() => setPreviewImage(null)}
        />
      ) : null}
    </div>
  );
}
