import { cn } from "@/lib/utils";
import { useWorkflowRun, WORKFLOW_RUN_MEDIA_TABS } from "./useWorkflowRun";
import { WorkflowRunOutput } from "./WorkflowRunPanelContent";

export function WorkflowPreviewPanel({ workflowTitle = "Custom Workflow" }: { workflowTitle?: string }) {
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
    setShowVizHint,
    fileInputRef,
    handleFileSelect,
    handleDropzoneClick,
    handleUrlSubmit,
    handleTabChange,
    handleRun,
  } = useWorkflowRun();
  const canRun = Boolean(selectedFile || previewUrl || url.trim());

  return (
    <div
      className="workflow-preview-bg flex h-full min-h-0 flex-1 flex-col overflow-hidden"
      style={{ padding: "clamp(0.75rem, 2vw, 1.5rem)" }}
    >
      <div
        className="mx-auto flex h-full min-h-0 w-full min-w-0 max-w-[804px] flex-1 flex-col items-stretch"
        style={{ gap: "clamp(1rem, 2vw, 1.5rem)" }}
      >
        <div className="flex w-full max-w-lg shrink-0 flex-col items-center text-center">
          <div className="chip text purple mb-2 sm:mb-3">{workflowTitle}</div>
          <h2
            className="bg-gradient-to-b from-gray-900 to-gray-700 bg-clip-text font-semibold tracking-tight text-transparent dark:from-gray-100 dark:to-gray-300"
            style={{
              fontSize: "clamp(1.25rem, 0.65rem + 2vw, 1.875rem)",
              lineHeight: 1.2,
            }}
          >
            Test Your Workflow
          </h2>
          <p
            className="mt-2 max-w-md text-pretty text-gray-600 dark:text-muted-foreground"
            style={{
              fontSize: "clamp(0.875rem, 0.7rem + 1vw, 1.0625rem)",
              lineHeight: 1.55,
            }}
          >
            Upload Images or Video to Test Your Workflow
          </p>
        </div>

        <div
          className="flex min-h-0 w-full min-w-0 flex-1 flex-col self-stretch"
          style={{ gap: "clamp(1.25rem, 2.5vw, 2.25rem)" }}
        >
          <div className="workflow-preview-glass flex min-h-0 w-full min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-white/70 bg-white/80 p-[clamp(0.875rem,2vw,1.375rem)] shadow-[0_1px_0_rgba(255,255,255,0.9)_inset,0_12px_40px_-12px_rgba(91,33,182,0.18)] ring-1 ring-violet-950/5 backdrop-blur-md dark:border-border/80 dark:bg-card/90 dark:shadow-none dark:ring-border">
            <div className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
              <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 overflow-hidden">
                <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
                  <div className="flex w-full min-w-0 shrink-0 items-center gap-1 overflow-x-auto rounded-lg bg-gray-100 p-1 [-webkit-overflow-scrolling:touch] dark:bg-muted">
                    {WORKFLOW_RUN_MEDIA_TABS.map((t) => {
                      const active = tab === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          className={cn(
                            "flex min-h-[44px] flex-1 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-all duration-150 md:min-h-[34px] md:py-1.5 md:text-xs",
                            active
                              ? "bg-white text-violet-900 shadow-sm ring-1 ring-violet-200/70 dark:bg-card dark:text-foreground dark:ring-border"
                              : "text-gray-600 hover:bg-white/60 hover:text-gray-900 dark:text-muted-foreground dark:hover:bg-[var(--state-hover)] dark:hover:text-foreground",
                          )}
                          onClick={() => handleTabChange(t.id)}
                        >
                          <i
                            className={cn("fas shrink-0 text-xs md:text-[10px]", t.icon)}
                            aria-hidden
                          />
                          {t.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                    {tab === "file" ? (
                      <div className="relative flex min-h-0 flex-1 flex-col">
                        <button
                          type="button"
                          title="Include the output of every block in the response"
                          className="group absolute right-3 top-3 z-10 flex items-center gap-1.5 rounded-full bg-white/80 px-2.5 py-1 text-[11px] font-medium text-gray-500 ring-1 ring-gray-200 backdrop-blur-sm transition-colors hover:bg-white hover:text-gray-700 dark:bg-card/80 dark:text-muted-foreground dark:ring-border dark:hover:bg-card dark:hover:text-foreground"
                          onClick={() => setDebugMode(!debugMode)}
                        >
                          <span
                            className={cn(
                              "inline-block h-2 w-2 rounded-full transition-colors",
                              debugMode
                                ? "bg-violet-500"
                                : "bg-gray-300 group-hover:bg-gray-400 dark:bg-muted",
                            )}
                          />
                          Debug mode
                        </button>

                        <div
                          className={cn(
                            "relative flex h-full min-h-0 flex-1 flex-col rounded-xl border-2 border-dashed bg-white transition-colors dark:bg-background",
                            "border-[#D1D5DB] hover:border-gray-400 dark:border-border dark:hover:border-primary/40",
                          )}
                        >
                          <div
                            className="flex min-h-0 flex-1 cursor-pointer flex-col items-center justify-center gap-4 px-6 py-6"
                            onClick={handleDropzoneClick}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") handleDropzoneClick();
                            }}
                            role="button"
                            tabIndex={0}
                          >
                            {previewUrl ? (
                              <img
                                src={previewUrl}
                                alt="Preview"
                                className="max-h-full max-w-full flex-1 rounded-xl object-contain"
                              />
                            ) : (
                              <>
                                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white shadow-sm dark:bg-muted">
                                  <i className="fas fa-upload text-lg text-gray-400" aria-hidden />
                                </div>
                                <div className="text-center">
                                  <p className="text-sm font-medium text-gray-700 dark:text-foreground">
                                    Upload a short video or image
                                  </p>
                                  <p className="mt-1 text-xs text-gray-400 dark:text-muted-foreground">
                                    We support .mp4, .mov, .jpg, .jpeg, .png, and .webp
                                  </p>
                                  <p className="text-xs text-gray-400 dark:text-muted-foreground">
                                    Videos will be trimmed to 20 seconds.
                                  </p>
                                </div>
                              </>
                            )}
                            {selectedFile ? (
                              <p className="text-xs text-gray-500 dark:text-muted-foreground">
                                {selectedFile.name}
                              </p>
                            ) : null}
                          </div>

                          <div
                            className="relative w-full shrink-0 px-6 pb-4 pt-0"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="flex items-center gap-2">
                              <div className="relative flex-1">
                                <i
                                  className="fas fa-link absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-gray-300 dark:text-muted-foreground"
                                  aria-hidden
                                />
                                <input
                                  type="text"
                                  placeholder="or paste image URL"
                                  value={url}
                                  onChange={(e) => setUrl(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") handleUrlSubmit();
                                  }}
                                  className="w-full rounded-lg border border-gray-200 bg-gray-50 py-2.5 pl-7 pr-8 text-sm text-gray-700 placeholder-gray-400 transition-colors focus:border-purple-400 focus:bg-white focus:outline-none focus:ring-1 focus:ring-purple-400 md:py-1.5 md:text-xs dark:border-border dark:bg-muted dark:text-foreground dark:focus:border-primary dark:focus:ring-primary"
                                />
                              </div>
                            </div>
                          </div>

                          <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/*,video/*"
                            className="hidden"
                            onChange={handleFileSelect}
                          />
                        </div>
                      </div>
                    ) : (
                      <p className="flex min-h-0 flex-1 items-center justify-center rounded-xl border border-dashed border-gray-200 bg-gray-50/80 px-4 py-8 text-center text-sm text-gray-500 dark:border-border dark:bg-muted/40 dark:text-muted-foreground">
                        {tab === "webcam"
                          ? "Webcam capture is not available yet."
                          : "Connect a stream URL to run on live video."}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              <div className="workflow-preview-scroll flex w-full min-w-0 shrink-0 flex-col gap-2 overflow-y-auto overscroll-y-contain pb-[max(0.25rem,env(safe-area-inset-bottom,0px))] pt-3 [-webkit-overflow-scrolling:touch] [scrollbar-gutter:stable] [scrollbar-width:thin]">
                <button
                  type="button"
                  disabled={running || !canRun}
                  className={cn(
                    "flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-violet-600 to-violet-700 px-4 py-3.5 text-base font-semibold text-white shadow-md shadow-violet-600/25 ring-1 ring-violet-500/30 transition-all md:py-3 md:text-sm",
                    running || !canRun
                      ? "cursor-not-allowed opacity-45"
                      : "hover:from-violet-500 hover:to-violet-600 active:scale-[0.99]",
                  )}
                  onClick={() => void handleRun()}
                >
                  {running ? "Running…" : "Run Workflow"}
                </button>
                <WorkflowRunOutput
                  lastResult={lastResult}
                  showVizHint={false}
                  onDismissVizHint={() => setShowVizHint(false)}
                  onTestRun={() => void handleRun()}
                  compact
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
