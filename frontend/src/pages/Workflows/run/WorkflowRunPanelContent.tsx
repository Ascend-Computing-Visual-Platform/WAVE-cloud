import { Button } from "@/components/ui/button";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { useWorkflowRun } from "./useWorkflowRun";
import { WorkflowRunMediaInput } from "./WorkflowRunMediaInput";
import { WorkflowRunOutput } from "./WorkflowRunOutput";

export type WorkflowRunController = ReturnType<typeof useWorkflowRun>;

type WorkflowRunPanelContentProps = {
  run: WorkflowRunController;
  fileInputId: string;
};

export function WorkflowRunPanelContent({ run, fileInputId }: WorkflowRunPanelContentProps) {
  const { t } = useTranslation("workflows");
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
            <span>{t("input")}</span>
            <button
              type="button"
              className="flex h-6 w-6 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              aria-label={t("editInput")}
              onClick={() => toast.info(t("toast.editInputWip"))}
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
            <span className="font-medium text-foreground">{t("debugMode")}</span>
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
            {running ? t("running") : t("runWorkflow")}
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
