import type { ChangeEvent, RefObject } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { notifyComingSoon } from "@/lib/uiFeedback";
import {
  useWorkflowRun,
  WORKFLOW_RUN_MEDIA_TABS,
  type WorkflowRunMediaTab,
} from "./useWorkflowRun";

export type WorkflowRunController = ReturnType<typeof useWorkflowRun>;

type WorkflowRunPanelContentProps = {
  run: WorkflowRunController;
  fileInputId: string;
};

export function WorkflowRunPanelContent({ run, fileInputId }: WorkflowRunPanelContentProps) {
  const {
    tab,
    debugMode,
    setDebugMode,
    url,
    setUrl,
    selectedFile,
    previewUrl,
    running,
    lastResult,
    showVizHint,
    setShowVizHint,
    fileInputRef,
    handleFileSelect,
    handleDropzoneClick,
    handleUrlSubmit,
    handleTabChange,
    handleRun,
  } = run;

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden border-b border-border">
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border px-4 py-2.5">
          <div className="flex flex-1 items-center gap-2 text-sm font-medium text-foreground">
            <span>Input</span>
            <button
              type="button"
              className="flex h-6 w-6 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              aria-label="Edit input"
              onClick={() => notifyComingSoon("编辑输入")}
            >
              <i className="far fa-pencil text-xs" aria-hidden />
            </button>
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-xs">
            <input
              type="checkbox"
              className="size-3.5 rounded border-border accent-primary"
              checked={debugMode}
              onChange={(e) => setDebugMode(e.target.checked)}
            />
            <span className="font-medium text-foreground">Debug Mode</span>
          </label>
        </div>

        <WorkflowRunMediaInput
          tab={tab}
          url={url}
          setUrl={setUrl}
          selectedFile={selectedFile}
          previewUrl={previewUrl}
          fileInputId={fileInputId}
          fileInputRef={fileInputRef}
          onTabChange={handleTabChange}
          onDropzoneClick={handleDropzoneClick}
          onFileSelect={handleFileSelect}
          onUrlSubmit={handleUrlSubmit}
        />

        <div className="shrink-0 border-t border-border px-4 py-3">
          <Button
            type="button"
            className="w-full gap-2"
            disabled={running}
            data-walkthrough="preview-run-button"
            onClick={() => void handleRun()}
          >
            <i className="far fa-fw fa-play" aria-hidden />
            {running ? "Running…" : "Run"}
          </Button>
        </div>
      </div>

      <WorkflowRunOutput
        lastResult={lastResult}
        showVizHint={showVizHint}
        onDismissVizHint={() => setShowVizHint(false)}
        onTestRun={() => void handleRun()}
      />
    </div>
  );
}

export function WorkflowRunMediaInput({
  tab,
  url,
  setUrl,
  selectedFile,
  previewUrl,
  fileInputId,
  fileInputRef,
  onTabChange,
  onDropzoneClick,
  onFileSelect,
  onUrlSubmit,
  variant = "sidebar",
}: {
  tab: WorkflowRunMediaTab;
  url: string;
  setUrl: (v: string) => void;
  selectedFile: File | null;
  previewUrl: string | null;
  fileInputId: string;
  fileInputRef: RefObject<HTMLInputElement | null>;
  onTabChange: (id: WorkflowRunMediaTab) => void;
  onDropzoneClick: () => void;
  onFileSelect: (e: ChangeEvent<HTMLInputElement>) => void;
  onUrlSubmit: () => void;
  variant?: "sidebar" | "preview";
}) {
  const tabBtnClass =
    variant === "preview"
      ? "flex min-h-[44px] flex-1 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-[var(--radius-md)] px-3 py-2 text-sm font-medium transition-colors duration-150 md:min-h-[34px] md:py-1.5 md:text-xs"
      : "flex flex-1 items-center justify-center gap-2 rounded-md border px-3 py-2 text-sm font-medium transition-all";

  return (
    <div
      className={cn(
        "min-h-0 flex-1 overflow-y-auto",
        variant === "sidebar" ? "px-4 py-3" : "flex w-full min-w-0 flex-1 flex-col px-0 py-0",
      )}
    >
      <div
        className={cn(
          "flex flex-col gap-2",
          variant === "preview" && "min-h-0 w-full flex-1",
        )}
      >
        {variant === "sidebar" ? (
          <div className="text-xs font-medium text-muted-foreground">Media</div>
        ) : null}
        <div
          className={cn(
            "flex w-full shrink-0 gap-1 overflow-x-auto p-1",
            variant === "preview"
              ? "rounded-[var(--radius-md)] bg-muted"
              : "rounded-lg bg-muted",
          )}
        >
          {WORKFLOW_RUN_MEDIA_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              data-walkthrough={`media-type-${t.id}`}
              className={cn(
                tabBtnClass,
                tab === t.id
                  ? variant === "preview"
                    ? "workflow-segment-active"
                    : "border-border bg-card text-foreground shadow-none"
                  : variant === "preview"
                    ? "text-muted-foreground hover:bg-[var(--state-hover)] hover:text-foreground"
                    : "border-transparent bg-transparent text-muted-foreground hover:text-foreground",
              )}
              onClick={() => onTabChange(t.id)}
            >
              <i className={cn("far", t.icon, variant === "preview" && "shrink-0 text-xs md:text-[10px]")} aria-hidden />
              <span>{t.label}</span>
            </button>
          ))}
        </div>

        {tab === "file" ? (
          <div
            className={cn(
              "group relative overflow-hidden transition-colors",
              variant === "preview"
                ? "flex min-h-0 w-full flex-1 cursor-pointer flex-col items-center justify-center rounded-[var(--radius-md)] border-2 border-dashed border-border bg-background px-6 pb-4 pt-6 hover:border-primary/40 hover:bg-[var(--state-hover)]"
                : "rounded-lg border-2 border-dashed border-border bg-gradient-to-br from-muted/50 to-muted p-6 hover:border-primary/50",
            )}
            onClick={onDropzoneClick}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") onDropzoneClick();
            }}
            role="button"
            tabIndex={0}
          >
            {variant === "sidebar" ? (
              <SidebarFileDropzone
                previewUrl={previewUrl}
                selectedFile={selectedFile}
                fileInputId={fileInputId}
                url={url}
                setUrl={setUrl}
                fileInputRef={fileInputRef}
                onFileSelect={onFileSelect}
                onUrlSubmit={onUrlSubmit}
              />
            ) : (
              <PreviewFileDropzone
                previewUrl={previewUrl}
                selectedFile={selectedFile}
                url={url}
                setUrl={setUrl}
                fileInputRef={fileInputRef}
                onFileSelect={onFileSelect}
                onUrlSubmit={onUrlSubmit}
              />
            )}
          </div>
        ) : (
          <p
            className={cn(
              "rounded-lg border border-dashed border-border bg-muted/40 px-4 py-8 text-center text-sm text-muted-foreground",
              variant === "preview" && "flex min-h-0 flex-1 items-center justify-center",
            )}
          >
            {tab === "webcam"
              ? "Webcam capture is not available yet."
              : "Connect a stream URL to run on live video."}
          </p>
        )}
      </div>
    </div>
  );
}

function SidebarFileDropzone({
  previewUrl,
  selectedFile,
  fileInputId,
  url,
  setUrl,
  fileInputRef,
  onFileSelect,
  onUrlSubmit,
}: {
  previewUrl: string | null;
  selectedFile: File | null;
  fileInputId: string;
  url: string;
  setUrl: (v: string) => void;
  fileInputRef: RefObject<HTMLInputElement | null>;
  onFileSelect: (e: ChangeEvent<HTMLInputElement>) => void;
  onUrlSubmit: () => void;
}) {
  return (
    <>
      <div className="flex w-full flex-col justify-center gap-4">
        <div className="flex flex-col items-center gap-3">
          {previewUrl ? (
            <img src={previewUrl} alt="Preview" className="max-h-40 rounded-lg object-contain" />
          ) : (
            <>
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-card p-4 shadow-none ring-1 ring-border transition-shadow group-hover:ring-primary/30">
                <i className="fas fa-photo-video text-3xl text-primary" aria-hidden />
              </div>
              <div className="text-center">
                <div className="text-sm font-medium text-foreground group-hover:text-primary">
                  Drop media file here
                </div>
                <div className="text-sm text-muted-foreground group-hover:text-primary/80">
                  or click to browse files
                </div>
              </div>
            </>
          )}
          {selectedFile ? (
            <p className="text-xs text-muted-foreground">{selectedFile.name}</p>
          ) : null}
        </div>
        <label
          htmlFor={fileInputId}
          data-walkthrough="choose-file-label"
          className="flex w-full cursor-pointer items-center justify-center rounded-lg border border-primary/30 bg-card px-4 py-3 text-sm font-medium text-primary transition-colors hover:border-primary/50 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          onClick={(e) => e.stopPropagation()}
        >
          <i className="fas fa-upload mr-2" aria-hidden />
          Choose Image or Video
        </label>
      </div>
      <Input
        className="mt-2"
        placeholder="Enter Image URL"
        type="text"
        value={url}
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => setUrl(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") onUrlSubmit();
        }}
      />
      <input
        id={fileInputId}
        ref={fileInputRef}
        type="file"
        accept="image/*,video/*"
        hidden
        onChange={onFileSelect}
      />
    </>
  );
}

function PreviewFileDropzone({
  previewUrl,
  selectedFile,
  url,
  setUrl,
  fileInputRef,
  onFileSelect,
  onUrlSubmit,
}: {
  previewUrl: string | null;
  selectedFile: File | null;
  url: string;
  setUrl: (v: string) => void;
  fileInputRef: RefObject<HTMLInputElement | null>;
  onFileSelect: (e: ChangeEvent<HTMLInputElement>) => void;
  onUrlSubmit: () => void;
}) {
  return (
    <div
      className="flex h-full min-h-0 w-full flex-1 flex-col items-center justify-center gap-4"
      onClick={(e) => e.stopPropagation()}
    >
      {previewUrl ? (
        <img
          src={previewUrl}
          alt="Preview"
          className="max-h-48 rounded-[var(--radius-md)] object-contain"
        />
      ) : (
        <>
          <div className="flex h-12 w-12 items-center justify-center rounded-[var(--radius-md)] bg-muted">
            <i className="fas fa-upload text-lg text-muted-foreground" aria-hidden />
          </div>
          <div className="text-center">
            <p className="text-sm font-medium text-foreground">Upload a short video or image</p>
            <p className="mt-1 text-xs text-muted-foreground">
              We support .mp4, .mov, .jpg, .jpeg, .png, and .webp
            </p>
          </div>
        </>
      )}
      {selectedFile ? (
        <p className="text-xs text-muted-foreground">已选择：{selectedFile.name}</p>
      ) : null}
      <div className="relative w-full pt-3">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <i className="fas fa-link absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground" aria-hidden />
            <Input
              type="text"
              placeholder="or paste image URL"
              className="h-9 py-2 pl-7 pr-8 text-sm md:h-8 md:text-xs"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") onUrlSubmit();
              }}
            />
          </div>
          {url.trim() ? (
            <Button
              type="button"
              size="sm"
              className="shrink-0"
              onClick={(e) => {
                e.stopPropagation();
                onUrlSubmit();
              }}
            >
              加载
            </Button>
          ) : null}
        </div>
      </div>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,video/*"
        className="hidden"
        onChange={onFileSelect}
      />
    </div>
  );
}

export function WorkflowRunOutput({
  lastResult,
  showVizHint,
  onDismissVizHint,
  onTestRun,
  compact = false,
}: {
  lastResult: Array<Record<string, unknown>> | null;
  showVizHint: boolean;
  onDismissVizHint: () => void;
  onTestRun: () => void;
  compact?: boolean;
}) {
  if (compact) {
    return lastResult ? (
      <pre className="max-h-32 overflow-auto rounded-[var(--radius-md)] bg-muted/90 p-3 text-left text-xs text-foreground">
        {JSON.stringify(lastResult, null, 2)}
      </pre>
    ) : null;
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="flex shrink-0 items-center gap-2 border-b border-border px-4 py-2.5">
        <span className="text-sm font-medium text-foreground">Output</span>
        <button
          type="button"
          className="flex h-6 w-6 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          aria-label="Edit output"
          onClick={() => notifyComingSoon("编辑输出")}
        >
          <i className="far fa-pencil text-xs" aria-hidden />
        </button>
      </div>

      {showVizHint ? (
        <div className="flex shrink-0 items-center gap-2 border-b border-border bg-primary/10 px-4 py-2">
          <i className="far fa-draw-square text-primary" aria-hidden />
          <span className="flex-1 text-sm text-foreground">Try adding a visualization block.</span>
          <button
            type="button"
            className="rounded-md bg-primary px-3 py-1 text-xs font-medium text-primary-foreground transition-colors hover:bg-[var(--primary-interactive-hover)]"
            onClick={() => notifyComingSoon("添加可视化块")}
          >
            Add
          </button>
          <button
            type="button"
            className="flex h-6 w-6 items-center justify-center rounded-md text-primary transition-colors hover:bg-primary/15"
            aria-label="Dismiss hint"
            onClick={onDismissVizHint}
          >
            <i className="far fa-times text-sm" aria-hidden />
          </button>
        </div>
      ) : null}

      <div className="min-h-0 flex-1 overflow-auto p-4">
        {lastResult ? (
          <pre className="rounded-lg bg-muted p-3 text-left text-xs text-foreground">
            {JSON.stringify(lastResult, null, 2)}
          </pre>
        ) : (
          <div className="flex h-full min-h-[120px] items-center justify-center text-sm text-muted-foreground">
            <button type="button" className="hover:text-primary hover:underline" onClick={onTestRun}>
              Test Workflow
            </button>{" "}
            to see the output here.
          </div>
        )}
      </div>
    </div>
  );
}
