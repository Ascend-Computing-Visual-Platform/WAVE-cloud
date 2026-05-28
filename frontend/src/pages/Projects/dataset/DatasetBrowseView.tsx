import { useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { notifyComingSoon } from "@/lib/uiFeedback";
import { BatchImagePreviewLightbox } from "../annotate/BatchImagePreviewLightbox";
import type { ProjectImage } from "../shared/projectDatasetStore";
import {
  filterDatasetImages,
  formatPageRange,
  paginateImages,
  type DatasetSortOption,
  type DatasetViewMode,
} from "./datasetBrowseUtils";
import "./project-dataset-browse.css";

const PAGE_SIZE_OPTIONS = [25, 50, 100] as const;
const SORT_OPTIONS: { value: DatasetSortOption; label: string }[] = [
  { value: "newest", label: "Newest" },
  { value: "oldest", label: "Oldest" },
  { value: "name", label: "Name" },
];

function DatasetImageCard({
  image,
  selected,
  showAnnotations,
  onToggleSelect,
  onPreview,
}: {
  image: ProjectImage;
  selected: boolean;
  showAnnotations: boolean;
  onToggleSelect: () => void;
  onPreview: () => void;
}) {
  return (
    <li
      className={cn(
        "m3-dataset-image-card list-none",
        selected && "m3-dataset-image-card--selected",
      )}
      data-image-id={image.id}
    >
      <div
        className="m3-dataset-image-card-link"
        role="button"
        tabIndex={0}
        onClick={onPreview}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") onPreview();
        }}
      >
        <button
          type="button"
          title="Search similar images"
          className="m3-dataset-similar-btn absolute left-4 top-4 z-30 flex size-6 cursor-pointer items-center justify-center rounded-md border border-[var(--outline-variant)] bg-card text-foreground transition hover:bg-[var(--state-hover)]"
          onClick={(e) => {
            e.stopPropagation();
            notifyComingSoon("Search similar images");
          }}
        >
          <i className="fas fa-search text-xs" aria-hidden />
        </button>

        <div className="m3-dataset-image-thumb">
          <div className="m3-dataset-checkbox-btn absolute -right-0.5 -top-0.5 z-30">
            <label className="flex cursor-pointer items-center" aria-label={`选择 ${image.name}`}>
              <span
                className={cn(
                  "group relative flex size-6 items-center justify-center overflow-hidden rounded-md border border-[var(--outline-variant)] bg-card shadow-sm transition hover:bg-[var(--state-hover)]",
                  selected && "border-primary bg-primary/10",
                )}
              >
                <i
                  className={cn(
                    "far fa-check pointer-events-none text-xs",
                    selected ? "text-primary" : "text-muted-foreground group-hover:text-foreground",
                  )}
                  aria-hidden
                />
                <input
                  type="checkbox"
                  className="absolute inset-0 m-0 size-6 cursor-pointer opacity-0"
                  checked={selected}
                  aria-checked={selected}
                  onChange={(e) => {
                    e.stopPropagation();
                    onToggleSelect();
                  }}
                  onClick={(e) => e.stopPropagation()}
                />
              </span>
            </label>
          </div>

          <img src={image.previewUrl} alt="" />
          {showAnnotations && image.annotated ? (
            <div className="m3-dataset-image-overlay" aria-hidden />
          ) : null}

          {image.annotated ? (
            <div className="m3-dataset-train-badge">
              <i className="fas fa-running text-xs" aria-hidden />
              <span className="m3-dataset-train-badge-label">Train</span>
            </div>
          ) : null}
        </div>

        <p
          title={image.name}
          className="mt-2 truncate break-all text-center text-xs font-normal text-muted-foreground"
        >
          {image.name}
        </p>
      </div>
    </li>
  );
}

export function DatasetBrowseView({
  images,
  onUpload,
}: {
  images: ProjectImage[];
  onUpload: () => void;
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const [filenameFilter, setFilenameFilter] = useState("");
  const [sortBy, setSortBy] = useState<DatasetSortOption>("newest");
  const [showAnnotations, setShowAnnotations] = useState(true);
  const [viewMode, setViewMode] = useState<DatasetViewMode>("grid");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(50);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [previewImage, setPreviewImage] = useState<ProjectImage | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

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
              <h1 className="m-0 text-2xl font-semibold text-foreground">Dataset</h1>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                className="relative gap-1.5 px-2 text-[11px] shadow-none"
                onClick={() => notifyComingSoon("How to Search")}
              >
                <i className="far fa-question-circle" aria-hidden />
                How to Search
              </Button>
            </div>
            <div className="flex flex-row flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                className="gap-2 rounded-[var(--radius-full)] shadow-none"
                onClick={() => notifyComingSoon("Train Model")}
              >
                <i className="far fa-bolt" aria-hidden />
                Train Model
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
                      <div className="m3-dataset-search-input-wrap">
                        <input
                          type="search"
                          className="m3-dataset-search-input"
                          placeholder="Search images"
                          value={searchQuery}
                          onChange={(e) => {
                            setSearchQuery(e.target.value);
                            setPage(1);
                          }}
                        />
                        <div className="m3-dataset-search-actions">
                          {searchQuery ? (
                            <button
                              type="button"
                              className="far fa-times flex h-full w-5 items-center justify-center text-sm text-muted-foreground transition hover:text-foreground"
                              aria-label="Clear search"
                              onClick={() => {
                                setSearchQuery("");
                                setPage(1);
                              }}
                            />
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
                            Search
                          </Button>
                        </div>
                      </div>
                    </div>
                    <div className="flex h-full shrink-0">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        className="gap-2 shadow-none"
                        title="Download search results"
                        onClick={() => notifyComingSoon("Export")}
                      >
                        <i className="far fa-download" aria-hidden />
                        Export
                      </Button>
                    </div>
                  </div>
                </div>

                <div className="flex flex-row flex-wrap justify-between gap-2">
                  <div className="flex flex-row flex-wrap gap-1">
                    <Input
                      className="h-9 w-44 text-sm shadow-none"
                      placeholder="Filter by filename"
                      value={filenameFilter}
                      onChange={(e) => {
                        setFilenameFilter(e.target.value);
                        setPage(1);
                      }}
                    />
                    <button
                      type="button"
                      className="m3-dataset-filter-btn"
                      onClick={() => notifyComingSoon("Split filter")}
                    >
                      Split
                      <i className="far fa-chevron-down text-xs opacity-75" aria-hidden />
                    </button>
                    <button
                      type="button"
                      className="m3-dataset-filter-btn"
                      onClick={() => notifyComingSoon("Classes filter")}
                    >
                      Classes
                      <i className="far fa-chevron-down text-xs opacity-75" aria-hidden />
                    </button>
                    <button
                      type="button"
                      className="m3-dataset-filter-btn"
                      onClick={() => notifyComingSoon("Tags filter")}
                    >
                      Tags
                      <i className="far fa-chevron-down text-xs opacity-75" aria-hidden />
                    </button>
                    <Select
                      value={sortBy}
                      onValueChange={(v) => setSortBy(v as DatasetSortOption)}
                    >
                      <SelectTrigger className="m3-dataset-filter-btn h-9 min-w-[7rem] shadow-none">
                        <span className="text-muted-foreground">Sort By</span>
                        <SelectValue />
                        <i className="far fa-chevron-down ml-1 text-xs opacity-75" aria-hidden />
                      </SelectTrigger>
                      <SelectContent>
                        {SORT_OPTIONS.map((opt) => (
                          <SelectItem key={opt.value} value={opt.value}>
                            {opt.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <button
                      type="button"
                      className="m3-dataset-filter-btn"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <i className="far fa-image" aria-hidden />
                      Search by Image
                    </button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={() => notifyComingSoon("Search by Image")}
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
                        Show annotations
                      </label>
                    </div>
                    <div className="flex text-xs">
                      <button
                        type="button"
                        className={cn(
                          "m3-dataset-view-toggle-btn rounded-l-md",
                          viewMode === "list"
                            ? "m3-dataset-view-toggle-btn--active"
                            : "m3-dataset-view-toggle-btn--idle",
                        )}
                        aria-label="List view"
                        onClick={() => {
                          setViewMode("list");
                          notifyComingSoon("List view");
                        }}
                      >
                        <i className="far fa-list-ul" aria-hidden />
                      </button>
                      <button
                        type="button"
                        className={cn(
                          "m3-dataset-view-toggle-btn rounded-r-md",
                          viewMode === "grid"
                            ? "m3-dataset-view-toggle-btn--active"
                            : "m3-dataset-view-toggle-btn--idle",
                        )}
                        aria-label="Grid view"
                        onClick={() => setViewMode("grid")}
                      >
                        <i className="far fa-th" aria-hidden />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div
            id="imageGridContainer"
            className="relative mx-auto min-h-0 w-full max-w-5xl flex-1 overflow-auto"
          >
            {images.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-4 py-16 text-center">
                <p className="text-lg font-medium text-foreground">No images in this project yet</p>
                <p className="text-sm text-muted-foreground">Upload images to browse your dataset</p>
                <Button type="button" className="gap-2 rounded-[var(--radius-full)]" onClick={onUpload}>
                  <i className="fas fa-arrow-up text-xs" aria-hidden />
                  Upload Images
                </Button>
              </div>
            ) : filteredImages.length === 0 ? (
              <p className="py-16 text-center text-sm text-muted-foreground">No images match your search</p>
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
                    <input
                      type="checkbox"
                      checked={selectedIds.has(img.id)}
                      onChange={() => toggleSelect(img.id)}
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
          </div>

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
                      {selectedIds.size} images selected
                    </span>
                  </label>
                  <div className="flex flex-row flex-wrap items-center gap-2">
                    {[
                      { icon: "fa-tag", label: "Add Tags & Metadata" },
                      { icon: "fa-send-back", label: "Reassign For Labeling" },
                      { icon: "fa-empty-set", label: "Mark Null" },
                      { icon: "fa-columns", label: "Change Dataset Split" },
                      { icon: "fa-file-times", label: "Delete Image" },
                    ].map(({ icon, label }) => (
                      <Button
                        key={label}
                        type="button"
                        variant="secondary"
                        size="xs"
                        className="gap-1.5 shadow-none"
                        disabled={selectedIds.size === 0}
                        onClick={() => notifyComingSoon(label)}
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
                      Images per page:
                    </span>
                    <Select
                      value={String(pageSize)}
                      onValueChange={(v) => {
                        setPageSize(Number(v));
                        setPage(1);
                      }}
                    >
                      <SelectTrigger className="h-7 gap-1 px-2 text-xs shadow-none">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {PAGE_SIZE_OPTIONS.map((n) => (
                          <SelectItem key={n} value={String(n)}>
                            {n}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex flex-row items-center pl-4">
                    <Button
                      type="button"
                      variant="secondary"
                      size="icon-xs"
                      className="size-6 rounded-full shadow-none"
                      disabled={safePage <= 1}
                      aria-label="Previous page"
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                    >
                      <i className="far fa-chevron-left text-[10px]" aria-hidden />
                    </Button>
                    <span className="flex shrink-0 items-center whitespace-nowrap px-3 text-xs text-muted-foreground">
                      <span className="mr-1 font-semibold text-foreground">
                        {formatPageRange(safePage, pageSize, filteredImages.length)}
                      </span>
                      of {filteredImages.length}
                    </span>
                    <Button
                      type="button"
                      variant="secondary"
                      size="icon-xs"
                      className="size-6 rounded-full shadow-none"
                      disabled={safePage >= totalPages}
                      aria-label="Next page"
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
