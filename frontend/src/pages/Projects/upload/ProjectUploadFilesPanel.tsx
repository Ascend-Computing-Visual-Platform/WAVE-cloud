import { emptyStateClass } from "@/lib/m3Classes";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { ScrollAreaFill } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import { pe } from "../shared/projectM3Classes";
import {
  filterUploadFiles,
  type UploadFileItem,
  type UploadFilterTab,
  type UploadPhase,
  estimateImportRemainingMs,
  estimateUploadRemainingMs,
  formatRemainingDuration,
  uploadFileCounts,
  uploadOverallProgress,
  recreateUploadPreviewUrl,
  isBlobPreviewUrl,
  DATASET_UPLOAD_ACCEPT,
  UPLOAD_THUMB_PAGE_SIZE,
} from "./uploadPageUtils";

const FILTER_TABS: { id: UploadFilterTab; label: string }[] = [
  { id: "all", label: "所有图片" },
  { id: "annotated", label: "已标注" },
  { id: "unannotated", label: "未标注" },
];

function UploadFilterTabs({
  tab,
  counts,
  onTabChange,
}: {
  tab: UploadFilterTab;
  counts: ReturnType<typeof uploadFileCounts>;
  onTabChange: (tab: UploadFilterTab) => void;
}) {
  return (
    <div
      className="flex flex-wrap items-center gap-0 px-4 py-2"
      role="tablist"
      aria-label="筛选图像"
    >
      {FILTER_TABS.map((item, index) => {
        const count = counts[item.id];
        const selected = tab === item.id;
        return (
          <Fragment key={item.id}>
            {index > 0 ? (
              <Separator orientation="vertical" className="mx-2 h-5 self-center" />
            ) : null}
            <button
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => onTabChange(item.id)}
              className={cn(
                "inline-flex items-center gap-2 rounded-[var(--radius-full)] px-3 py-1.5 text-sm font-medium shadow-none transition-colors",
                selected
                  ? "bg-[var(--menu-list-item-active-bg)] text-[var(--menu-list-item-active-fg)] active:bg-[var(--menu-list-item-pressed-bg)]"
                  : "text-muted-foreground hover:bg-[var(--state-hover)] active:bg-[var(--state-pressed)] hover:text-foreground",
              )}
            >
              {item.label}
              <span
                className={cn(
                  "rounded-[var(--radius-full)] px-1.5 py-0.5 font-mono text-[10px]",
                  selected
                    ? "bg-primary/20 text-primary"
                    : "bg-[var(--surface-container-highest)] text-muted-foreground",
                )}
              >
                {count}
              </span>
            </button>
          </Fragment>
        );
      })}
    </div>
  );
}

function isServerPreviewUrl(url: string): boolean {
  return url.length > 0 && !isBlobPreviewUrl(url);
}

function LazyUploadPreviewImage({
  item,
  className,
}: {
  item: UploadFileItem;
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const ownedBlobRef = useRef<string | null>(null);
  const [nearViewport, setNearViewport] = useState(false);
  const [blobUrl, setBlobUrl] = useState<string | null>(() =>
    isBlobPreviewUrl(item.previewUrl) ? item.previewUrl : null,
  );
  const [previewOverride, setPreviewOverride] = useState<string | null>(null);
  const previewRetryRef = useRef(0);

  const serverUrl = isServerPreviewUrl(item.previewUrl) ? item.previewUrl : null;
  const displayUrl = previewOverride ?? serverUrl ?? blobUrl;

  useEffect(() => {
    if (serverUrl) return;
    const node = containerRef.current;
    if (!node) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) setNearViewport(true);
      },
      { rootMargin: "240px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [item.id, serverUrl]);

  useEffect(() => {
    if (serverUrl) {
      if (ownedBlobRef.current) {
        URL.revokeObjectURL(ownedBlobRef.current);
        ownedBlobRef.current = null;
      }
      return;
    }

    if (!nearViewport || ownedBlobRef.current) return;

    const url = URL.createObjectURL(item.file);
    ownedBlobRef.current = url;
    setBlobUrl(url);
  }, [item.id, item.file, nearViewport, serverUrl]);

  useEffect(() => {
    return () => {
      if (ownedBlobRef.current) {
        URL.revokeObjectURL(ownedBlobRef.current);
        ownedBlobRef.current = null;
      }
    };
  }, [item.id]);

  const handlePreviewError = useCallback(() => {
    if (serverUrl) return;
    if (previewRetryRef.current >= 2) return;
    previewRetryRef.current += 1;
    if (ownedBlobRef.current) {
      URL.revokeObjectURL(ownedBlobRef.current);
      ownedBlobRef.current = null;
    }
    const next = recreateUploadPreviewUrl(item);
    ownedBlobRef.current = next;
    setBlobUrl(next);
    setPreviewOverride(null);
  }, [item, serverUrl]);

  return (
    <div ref={containerRef} className="absolute inset-0">
      {displayUrl ? (
        <img
          src={displayUrl}
          alt=""
          decoding="async"
          className={className}
          onError={handlePreviewError}
        />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center text-muted-foreground">
          <i className="far fa-image text-lg" aria-hidden />
        </div>
      )}
    </div>
  );
}

function UploadThumbnail({
  item,
  selected,
  uploading,
  onSelect,
  onRemove,
}: {
  item: UploadFileItem;
  selected: boolean;
  uploading: boolean;
  onSelect: () => void;
  onRemove: () => void;
}) {
  const showUploadBar = item.status === "uploading" || item.status === "throttled";
  const showProcessing = item.status === "processing";
  const showComplete = item.status === "complete";

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") onSelect();
      }}
      className={cn(
        "group relative flex min-w-0 w-full flex-col overflow-hidden rounded-[var(--radius-sm)] border bg-card transition-colors",
        selected ? "border-primary bg-primary/10" : "border-[var(--outline-variant)]",
      )}
    >
      {!uploading ? (
        <div className="absolute right-1.5 top-1.5 z-10 flex gap-1 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
          <button
            type="button"
            className="flex size-7 items-center justify-center rounded-full bg-[var(--surface-container-highest)] text-muted-foreground hover:bg-[var(--state-hover)] active:bg-[var(--state-pressed)] hover:text-destructive"
            aria-label="移除"
            onClick={(e) => {
              e.stopPropagation();
              onRemove();
            }}
          >
            <i className="far fa-trash-alt text-xs" aria-hidden />
          </button>
        </div>
      ) : null}

      <div className="relative aspect-square w-full overflow-hidden bg-[var(--surface-container-high)]">
        <LazyUploadPreviewImage
          item={item}
          className="absolute inset-0 size-full object-contain object-center"
        />
        {showProcessing ? (
          <div className="absolute inset-0 flex flex-col items-center justify-end bg-background/40 p-2">
            <div className="h-1 w-full overflow-hidden rounded-full bg-[var(--surface-container-highest)]">
              <div className="h-full w-2/3 animate-pulse rounded-full bg-primary" />
            </div>
          </div>
        ) : null}
        {showUploadBar ? (
          <div className="absolute inset-x-0 bottom-0 bg-background/50 p-1.5">
            <div className="h-1 w-full overflow-hidden rounded-full bg-[var(--surface-container-highest)]">
              <div
                className="h-full rounded-full bg-primary transition-[width] duration-150"
                style={{ width: `${item.progress}%` }}
              />
            </div>
          </div>
        ) : null}
        {showComplete ? (
          <div className="absolute bottom-1.5 right-1.5 flex size-6 items-center justify-center rounded-full bg-[var(--surface-container-highest)] text-primary">
            <i className="far fa-check-circle text-xs" aria-hidden />
          </div>
        ) : null}
        {item.status === "failed" ? (
          <div className="absolute inset-0 flex items-center justify-center bg-destructive/20">
            <i className="far fa-times-circle text-xl text-destructive" aria-hidden />
          </div>
        ) : null}
      </div>

      <p className="truncate px-2 py-1.5 text-xs text-muted-foreground" title={item.file.name}>
        {item.file.name}
      </p>
    </div>
  );
}

function UploadProgressBanner({
  fileCount,
  overallProgress,
  completedCount,
  uploadingCount,
  throttledCount,
  waitingCount,
  remainingMs,
}: {
  fileCount: number;
  overallProgress: number;
  completedCount: number;
  uploadingCount: number;
  throttledCount: number;
  waitingCount: number;
  remainingMs: number;
}) {
  return (
    <div className="px-4 py-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="animate-pulse text-sm font-medium text-foreground">正在上传文件…</h2>
        {completedCount < fileCount ? (
          <span className="text-xs font-medium text-primary">
            预计剩余 {formatRemainingDuration(remainingMs)}
          </span>
        ) : null}
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        {completedCount >= fileCount
          ? `已完成 ${fileCount} 个文件的上传`
          : `已完成 ${completedCount} / ${fileCount}，当前批次 ${uploadingCount} 个${throttledCount > 0 ? `，等待限流 ${throttledCount} 个` : ""}，队列等待 ${waitingCount} 个`}
      </p>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[var(--surface-container-highest)]">
        <div
          className="h-full rounded-full bg-primary transition-[width] duration-150"
          style={{ width: `${overallProgress}%` }}
        />
      </div>
    </div>
  );
}

function ImportProgressBanner({
  importingCount,
  processingCount,
  loadedCount,
  remainingMs,
}: {
  importingCount: number;
  processingCount: number;
  loadedCount: number;
  remainingMs: number;
}) {
  const isImporting = importingCount > 0;

  return (
    <div className="px-4 py-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="animate-pulse text-sm font-medium text-foreground">
          {isImporting ? "正在分批加载文件…" : "正在处理文件…"}
        </span>
        <span className="text-xs font-medium text-primary">
          预计剩余 {formatRemainingDuration(remainingMs)}
        </span>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        {isImporting
          ? `已加载 ${loadedCount} 张，还有 ${importingCount} 张待加载`
          : `正在处理 ${processingCount} 张，已完成 ${loadedCount - processingCount} / ${loadedCount}`}
      </p>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[var(--surface-container-highest)]">
        <div
          className="h-full rounded-full bg-primary transition-[width] duration-300"
          style={{
            width: `${Math.min(
              100,
              Math.max(
                4,
                isImporting
                  ? (loadedCount / Math.max(loadedCount + importingCount, 1)) * 100
                  : ((loadedCount - processingCount) / Math.max(loadedCount, 1)) * 100,
              ),
            )}%`,
          }}
        />
      </div>
    </div>
  );
}

function CompactUploadBar({
  dragOver,
  canSave,
  onDragEnter,
  onDragLeave,
  onDragOver,
  onDrop,
  onSelectFiles,
  onSelectFolder,
  onSave,
}: {
  dragOver: boolean;
  canSave: boolean;
  onDragEnter: (e: React.DragEvent) => void;
  onDragLeave: () => void;
  onDragOver: (e: React.DragEvent) => void;
  onDrop: (e: React.DragEvent) => void;
  onSelectFiles: () => void;
  onSelectFolder: () => void;
  onSave: () => void;
}) {
  return (
    <div
      onDragEnter={onDragEnter}
      onDragLeave={onDragLeave}
      onDragOver={onDragOver}
      onDrop={onDrop}
      className={cn(
        "flex shrink-0 flex-col gap-3 border-b px-4 py-3 transition-colors sm:flex-row sm:items-center sm:justify-between",
        pe.outline,
        dragOver ? "bg-primary/5" : "bg-[var(--surface-container-high)]",
      )}
    >
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-foreground">拖放图像、标注或视频到此处</p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          .jpg, .png, .bmp, .webp, .avif · 单文件最大 20MB
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="tonal"
          size="toolbar"
          className="gap-2"
          onClick={onSelectFiles}
        >
          <i className="far fa-file text-xs" aria-hidden />
          选择文件
        </Button>
        <Button
          type="button"
          variant="tonal"
          size="toolbar"
          className="gap-2"
          onClick={onSelectFolder}
        >
          <i className="far fa-folder text-xs" aria-hidden />
          选择文件夹
        </Button>
        {canSave ? (
          <Button
            type="button"
            size="toolbar"
          className="gap-2"
            onClick={onSave}
          >
            保存并继续
            <i className="fas fa-arrow-right text-xs" aria-hidden />
          </Button>
        ) : null}
      </div>
    </div>
  );
}

export function ProjectUploadFilesPanel({
  files,
  uploadPhase,
  importingCount = 0,
  dragOver,
  onDragEnter,
  onDragLeave,
  onDragOver,
  onDrop,
  onSelectFiles,
  onSelectFolder,
  onRemoveFile,
  onSave,
}: {
  files: UploadFileItem[];
  uploadPhase: UploadPhase;
  dragOver: boolean;
  onDragEnter: (e: React.DragEvent) => void;
  onDragLeave: () => void;
  onDragOver: (e: React.DragEvent) => void;
  onDrop: (e: React.DragEvent) => void;
  onSelectFiles: () => void;
  onSelectFolder: () => void;
  onRemoveFile: (id: string) => void;
  onSave: () => void;
  importingCount?: number;
}) {
  const [tab, setTab] = useState<UploadFilterTab>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [thumbPage, setThumbPage] = useState(1);

  const counts = useMemo(() => uploadFileCounts(files), [files]);
  const visible = useMemo(() => filterUploadFiles(files, tab), [files, tab]);
  const thumbPageCount = Math.max(1, Math.ceil(visible.length / UPLOAD_THUMB_PAGE_SIZE));
  const effectiveThumbPage = Math.min(thumbPage, thumbPageCount);
  const pagedVisible = useMemo(() => {
    const start = (effectiveThumbPage - 1) * UPLOAD_THUMB_PAGE_SIZE;
    return visible.slice(start, start + UPLOAD_THUMB_PAGE_SIZE);
  }, [visible, effectiveThumbPage]);
  const handleTabChange = useCallback((next: UploadFilterTab) => {
    setTab(next);
    setThumbPage(1);
  }, []);
  const processingCount = files.filter((f) => f.status === "processing").length;
  const uploading = uploadPhase === "uploading";
  const overallProgress = useMemo(() => uploadOverallProgress(files), [files]);
  const completedCount = files.filter((f) => f.status === "complete").length;
  const uploadingCount = files.filter(
    (f) => f.status === "uploading" || f.status === "throttled",
  ).length;
  const throttledCount = files.filter((f) => f.status === "throttled").length;
  const waitingCount = files.filter((f) => f.status === "ready").length;
  const canSave =
    uploadPhase === "idle" &&
    importingCount === 0 &&
    files.length > 0 &&
    files.every((f) => f.status === "ready" || f.status === "complete");

  const importRemainingEstimate = useMemo(
    () => estimateImportRemainingMs(importingCount, processingCount),
    [importingCount, processingCount],
  );
  const uploadRemainingEstimate = useMemo(
    () => estimateUploadRemainingMs(files),
    [files],
  );
  const importRemainingMs = importRemainingEstimate;
  const uploadRemainingMs = uploadRemainingEstimate;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        className={cn(
          "flex min-h-0 flex-1 flex-col overflow-hidden rounded-[var(--radius-lg)] border",
          pe.outline,
          "bg-card",
        )}
      >
        <CompactUploadBar
          dragOver={dragOver}
          canSave={canSave}
          onDragEnter={onDragEnter}
          onDragLeave={onDragLeave}
          onDragOver={onDragOver}
          onDrop={onDrop}
          onSelectFiles={onSelectFiles}
          onSelectFolder={onSelectFolder}
          onSave={onSave}
        />

        <Separator />

        <UploadFilterTabs tab={tab} counts={counts} onTabChange={handleTabChange} />

        <Separator />

        {uploading ? (
          <UploadProgressBanner
            fileCount={files.length}
            overallProgress={overallProgress}
            completedCount={completedCount}
            uploadingCount={uploadingCount}
            throttledCount={throttledCount}
            waitingCount={waitingCount}
            remainingMs={uploadRemainingMs}
          />
        ) : processingCount > 0 || importingCount > 0 ? (
          <ImportProgressBanner
            importingCount={importingCount}
            processingCount={processingCount}
            loadedCount={files.length}
            remainingMs={importRemainingMs}
          />
        ) : null}

        <ScrollAreaFill className="min-h-0 min-w-0 flex-1">
          <div className="min-w-0 p-4">
          {visible.length === 0 ? (
            <div className={emptyStateClass}>
            <p className="text-sm text-muted-foreground">此分类下暂无图像</p>
          </div>
          ) : (
            <>
              <div className="grid min-w-0 grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-3">
                {pagedVisible.map((item) => (
                  <UploadThumbnail
                    key={item.id}
                    item={item}
                    selected={selectedId === item.id}
                    uploading={uploading}
                    onSelect={() => setSelectedId(item.id)}
                    onRemove={() => onRemoveFile(item.id)}
                  />
                ))}
              </div>
              {thumbPageCount > 1 ? (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
                  <span>
                    第 {effectiveThumbPage} / {thumbPageCount} 页，共 {visible.length} 张
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="tonal"
                      size="sm"
                      disabled={effectiveThumbPage <= 1}
                      onClick={() => setThumbPage((page) => Math.max(1, page - 1))}
                    >
                      上一页
                    </Button>
                    <Button
                      type="button"
                      variant="tonal"
                      size="sm"
                      disabled={effectiveThumbPage >= thumbPageCount}
                      onClick={() => setThumbPage((page) => Math.min(thumbPageCount, page + 1))}
                    >
                      下一页
                    </Button>
                  </div>
                </div>
              ) : null}
            </>
          )}
          </div>
        </ScrollAreaFill>
      </div>
    </div>
  );
}

export function EmptyUploadDropzone({
  dragOver,
  fileInputRef,
  folderInputRef,
  onDragEnter,
  onDragLeave,
  onDragOver,
  onDrop,
  onFilesChange,
  onFolderChange,
  onSelectFiles,
  onSelectFolder,
}: {
  dragOver: boolean;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  folderInputRef: React.RefObject<HTMLInputElement | null>;
  onDragEnter: (e: React.DragEvent) => void;
  onDragLeave: () => void;
  onDragOver: (e: React.DragEvent) => void;
  onDrop: (e: React.DragEvent) => void;
  onFilesChange: (files: FileList | null) => void;
  onFolderChange: (files: FileList | null) => void;
  onSelectFiles: () => void;
  onSelectFolder: () => void;
}) {
  return (
    <div
      className={cn(
        "flex w-full min-h-[320px] flex-1 flex-col items-center justify-center rounded-[var(--radius-lg)] border-2 border-dashed transition-colors",
        dragOver
          ? "border-primary bg-primary/10"
          : "border-white/[0.12] bg-white/[0.02]",
      )}
    >
    <div
      role="button"
      tabIndex={0}
      onDragEnter={onDragEnter}
      onDragLeave={onDragLeave}
      onDragOver={onDragOver}
      onDrop={onDrop}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") onSelectFiles();
      }}
      className="flex w-full flex-col items-center justify-center gap-6 p-8 text-center"
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept={DATASET_UPLOAD_ACCEPT}
        className="hidden"
        onChange={(e) => {
          onFilesChange(e.target.files);
          e.target.value = "";
        }}
      />
      <input
        ref={folderInputRef}
        type="file"
        multiple
        className="hidden"
        {...({ webkitdirectory: "", directory: "" } as React.InputHTMLAttributes<HTMLInputElement>)}
        onChange={(e) => {
          onFolderChange(e.target.files);
          e.target.value = "";
        }}
      />

      <div className="flex size-14 items-center justify-center rounded-full bg-primary/15 text-primary">
        <i className="far fa-arrow-up text-2xl" aria-hidden />
      </div>
      <div className="flex flex-col gap-2">
        <h2 className="text-lg font-medium text-foreground">拖放文件到此处上传，或：</h2>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Button
            type="button"
            variant="tonal"
            size="toolbar"
          className="gap-2"
            onClick={onSelectFiles}
          >
            <i className="far fa-file text-xs" aria-hidden />
            选择文件
          </Button>
          <Button
            type="button"
            variant="tonal"
            size="toolbar"
          className="gap-2"
            onClick={onSelectFolder}
          >
            <i className="far fa-folder text-xs" aria-hidden />
            选择文件夹
          </Button>
        </div>
      </div>

      <div className="flex w-full max-w-2xl flex-col gap-3">
        <span className={pe.label}>支持的格式</span>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {[
            { icon: "fa-images", title: "图像", ext: ".jpg, .png, .bmp, .webp, .avif" },
            { icon: "fa-vector-square", title: "标注", ext: "26 种格式" },
            { icon: "fa-video", title: "视频", ext: ".mov, .mp4" },
            { icon: "fa-file-pdf", title: "PDF", ext: ".pdf" },
          ].map((f) => (
            <div
              key={f.title}
              className="flex flex-col gap-1 rounded-[var(--radius-sm)] bg-white/[0.03] px-3 py-2 text-left"
            >
              <div className="flex items-center gap-2 text-sm font-medium text-foreground">
                <i className={cn("far fa-fw text-primary", f.icon)} aria-hidden />
                {f.title}
              </div>
              <span className="text-xs text-muted-foreground">{f.ext}</span>
            </div>
          ))}
        </div>
        <p className="font-mono text-[10px] text-muted-foreground">
          *单文件最大 20MB，分辨率不超过 16,400 × 10,900 像素。
        </p>
      </div>
    </div>
    </div>
  );
}
