import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { ScrollAreaFill } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { pe } from "../shared/projectM3Classes";
import {
  filterUploadFiles,
  type UploadFileItem,
  type UploadFilterTab,
  type UploadPhase,
  uploadFileCounts,
  uploadOverallProgress,
} from "./uploadPageUtils";

const FILTER_TABS: { id: UploadFilterTab; label: string }[] = [
  { id: "all", label: "全部图像" },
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
    <div className="flex flex-wrap gap-1 border-b border-[var(--outline-variant)] pb-1">
      {FILTER_TABS.map((item) => {
        const count = counts[item.id];
        const selected = tab === item.id;
        return (
          <button
            key={item.id}
            type="button"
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
                selected ? "bg-primary/20 text-primary" : "bg-[var(--surface-container-highest)] text-muted-foreground",
              )}
            >
              {count}
            </span>
          </button>
        );
      })}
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
  const showUploadBar = item.status === "uploading";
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
        "group relative flex flex-col overflow-hidden rounded-[var(--radius-sm)] border bg-card transition-colors",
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

      <div className="relative aspect-square bg-[var(--surface-container-high)]">
        <img src={item.previewUrl} alt="" className="size-full object-cover" />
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
}: {
  fileCount: number;
  overallProgress: number;
  completedCount: number;
}) {
  return (
    <div className="border-b border-[var(--outline-variant)] px-4 py-4">
      <h2 className="animate-pulse text-sm font-medium text-foreground">正在上传文件…</h2>
      <p className="mt-1 text-xs text-muted-foreground">
        {completedCount >= fileCount
          ? `已完成 ${fileCount} 个文件的处理`
          : `正在上传 ${fileCount} 个文件，正在计算剩余时间…`}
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
}) {
  const [tab, setTab] = useState<UploadFilterTab>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const counts = useMemo(() => uploadFileCounts(files), [files]);
  const visible = useMemo(() => filterUploadFiles(files, tab), [files, tab]);
  const processingCount = files.filter((f) => f.status === "processing").length;
  const uploading = uploadPhase === "uploading";
  const overallProgress = useMemo(() => uploadOverallProgress(files), [files]);
  const completedCount = files.filter((f) => f.status === "complete").length;
  const canSave =
    uploadPhase === "idle" &&
    files.length > 0 &&
    files.every((f) => f.status === "ready" || f.status === "complete");

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <UploadFilterTabs tab={tab} counts={counts} onTabChange={setTab} />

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

        {uploading ? (
          <UploadProgressBanner
            fileCount={files.length}
            overallProgress={overallProgress}
            completedCount={completedCount}
          />
        ) : processingCount > 0 ? (
          <div className="border-b border-[var(--outline-variant)] px-4 py-2 text-sm text-muted-foreground">
            <span className="animate-pulse">正在处理文件…</span>
            <span className="ml-2 text-xs">
              已完成 {files.length - processingCount} / {files.length}
            </span>
          </div>
        ) : null}

        <ScrollAreaFill className="min-h-0 flex-1">
          <div className="p-4">
          {visible.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">此分类下暂无图像</p>
          ) : (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-3">
              {visible.map((item) => (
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
    <ScrollAreaFill
      className={cn(
        "min-h-[320px] flex-1 rounded-[var(--radius-lg)] border-2 border-dashed transition-colors",
        dragOver
          ? "border-primary bg-primary/5"
          : "border-[var(--outline-variant)] bg-[var(--surface-container-high)]",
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
      className="flex min-h-[320px] flex-col items-center justify-center gap-6 p-8 text-center"
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/*,.jpg,.jpeg,.png,.bmp,.webp,.avif,.gif"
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
            { icon: "fa-draw-square", title: "标注", ext: "26 种格式" },
            { icon: "fa-video", title: "视频", ext: ".mov, .mp4" },
            { icon: "fa-file-pdf", title: "PDF", ext: ".pdf" },
          ].map((f) => (
            <div
              key={f.title}
              className="flex flex-col gap-1 rounded-[var(--radius-sm)] border border-[var(--outline-variant)] bg-card px-3 py-2 text-left"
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
    </ScrollAreaFill>
  );
}
