import { useTranslation } from "react-i18next";
import { Input } from "@/components/ui/input";
import { ScrollAreaFill } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { useWorkflowRun } from "./useWorkflowRun";
import { WorkflowRunOutput } from "./WorkflowRunOutput";

export function WorkflowPreviewPanel({ workflowTitle }: { workflowTitle?: string }) {
  const { t } = useTranslation("workflows");
  const {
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
    handleRun,
  } = useWorkflowRun();
  const canRun = Boolean(selectedFile || previewUrl || url.trim());

  return (
    <div className="workflow-preview-bg flex h-full min-h-0 flex-1 flex-col overflow-hidden p-4 sm:p-6">
      <div className="mx-auto flex h-full min-h-0 w-full min-w-0 max-w-[804px] flex-1 flex-col items-stretch gap-4 sm:gap-6">
        <div className="flex w-full max-w-lg shrink-0 flex-col items-center text-center">
          <div className="mb-2 inline-flex items-center rounded-full bg-[var(--surface-container-high)] px-2.5 py-0.5 text-xs font-medium text-muted-foreground sm:mb-3">
            {workflowTitle}
          </div>
          <h2 className="text-2xl font-semibold tracking-tight text-foreground">
            {t("testYourWorkflow")}
          </h2>
          <p className="mt-1 max-w-md text-pretty text-sm text-muted-foreground">
            {t("uploadToTest")}
          </p>
        </div>

        <div className="flex min-h-0 w-full min-w-0 flex-1 flex-col self-stretch gap-5 sm:gap-8">
          <div className="flex min-h-0 w-full min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-[var(--outline-variant)] bg-[var(--surface-container)] p-4 shadow-none sm:p-5">
            <div className="relative flex min-h-0 min-w-0 flex-1 flex-col gap-3 overflow-hidden">
                  <div className="relative flex min-h-0 flex-1 flex-col">
                    <button
                      type="button"
                      title={t("includeAllBlockOutputs")}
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
                      {t("debugMode")}
                    </button>

                    <div
                      className={cn(
                        "relative flex min-h-0 flex-1 flex-col rounded-xl border-2 border-dashed bg-white transition-colors dark:bg-background",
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
                            alt={t("previewAlt")}
                            className="max-h-full max-w-full flex-1 rounded-xl object-contain"
                          />
                        ) : (
                          <>
                            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white shadow-sm dark:bg-muted">
                              <i className="fas fa-upload text-lg text-gray-400" aria-hidden />
                            </div>
                            <div className="text-center">
                              <p className="text-sm font-medium text-gray-700 dark:text-foreground">
                                {t("uploadMediaHint")}
                              </p>
                              <p className="mt-1 text-xs text-gray-400 dark:text-muted-foreground">
                                {t("supportedFormats")}
                              </p>
                              <p className="text-xs text-gray-400 dark:text-muted-foreground">
                                {t("videoTrimHint")}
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

                      <div className="relative w-full shrink-0 px-6 pb-4 pt-0">
                        <div className="flex items-center gap-2">
                          <div className="relative flex-1">
                            <i
                              className="fas fa-link absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-gray-300 dark:text-muted-foreground"
                              aria-hidden
                            />
                            <Input
                              type="text"
                              placeholder={t("pasteImageUrl")}
                              value={url}
                              onChange={(e) => setUrl(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") handleUrlSubmit();
                              }}
                              className="h-9 py-2 pl-7 pr-8 text-sm md:text-xs"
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

              <ScrollAreaFill className="workflow-preview-scroll flex w-full min-w-0 flex-1 flex-col gap-2 overscroll-y-contain pb-[max(0.25rem,env(safe-area-inset-bottom,0px))] pt-3">
                <WorkflowRunOutput
                  lastResult={lastResult}
                  showVizHint={false}
                  onDismissVizHint={() => setShowVizHint(false)}
                  onTestRun={() => void handleRun()}
                  compact
                />
              </ScrollAreaFill>

              <div className="shrink-0 pt-3">
                <button
                  type="button"
                  disabled={running || !canRun}
                  className={cn(
                    "flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 py-3.5 text-base font-semibold text-white shadow-sm transition-all md:py-3 md:text-sm",
                    running || !canRun
                      ? "cursor-not-allowed opacity-45"
                      : "hover:bg-violet-500 active:scale-[0.99]",
                  )}
                  onClick={() => void handleRun()}
                >
                  {running ? t("running") : t("runWorkflow")}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
