import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/Chip";
import { cn } from "@/lib/utils";
import { useWorkflowRun } from "./useWorkflowRun";
import { WorkflowRunMediaInput, WorkflowRunOutput } from "./WorkflowRunPanelContent";

export function WorkflowPreviewPanel() {
  const run = useWorkflowRun();
  const fileInputId = "workflow-preview-file-input";

  return (
    <div
      className="workflow-preview-bg flex h-full min-h-0 flex-1 flex-col overflow-hidden"
      style={{ padding: "clamp(0.75rem, 2vw, 1.5rem)" }}
    >
      <div
        className="mx-auto flex h-full min-h-0 w-full min-w-0 max-w-[804px] flex-1 flex-col items-center"
        style={{ gap: "clamp(1.25rem, 2.5vw, 2.25rem)" }}
      >
        <div className="flex w-full max-w-lg shrink-0 flex-col items-center text-center">
          <Chip className="mb-2 sm:mb-3">Custom Workflow</Chip>
          <h2
            className="font-semibold tracking-tight text-foreground"
            style={{
              fontSize: "clamp(1.25rem, 0.65rem + 2vw, 1.875rem)",
              lineHeight: 1.2,
            }}
          >
            Test Your Workflow
          </h2>
          <p
            className="mt-2 max-w-md text-pretty text-muted-foreground"
            style={{
              fontSize: "clamp(0.875rem, 0.7rem + 1vw, 1.0625rem)",
              lineHeight: 1.55,
            }}
          >
            Upload Images or Video to Test Your Workflow
          </p>
        </div>

        <div className="flex min-h-0 w-full min-w-0 flex-1 flex-col self-stretch">
          <div
            className="workflow-panel relative flex min-h-0 w-full min-w-0 flex-1 flex-col"
            style={{ padding: "clamp(0.875rem, 2vw, 1.375rem)" }}
          >
            <button
              type="button"
              title="Include the output of every block in the response"
              className="group absolute right-3 top-3 z-10 flex items-center gap-1.5 rounded-full bg-card/80 px-2.5 py-1 text-[11px] font-medium text-muted-foreground ring-1 ring-border backdrop-blur-sm transition-colors hover:bg-card hover:text-foreground"
              onClick={() => run.setDebugMode(!run.debugMode)}
            >
              <span
                className={cn(
                  "inline-block h-2 w-2 rounded-full transition-colors",
                  run.debugMode ? "bg-primary" : "bg-muted",
                )}
              />
              Debug mode
            </button>

            <WorkflowRunMediaInput
              tab={run.tab}
              url={run.url}
              setUrl={run.setUrl}
              selectedFile={run.selectedFile}
              previewUrl={run.previewUrl}
              fileInputId={fileInputId}
              fileInputRef={run.fileInputRef}
              onTabChange={run.handleTabChange}
              onDropzoneClick={run.handleDropzoneClick}
              onFileSelect={run.handleFileSelect}
              onUrlSubmit={run.handleUrlSubmit}
              variant="preview"
            />
          </div>
        </div>

        <div className="mt-auto flex w-full min-w-0 shrink-0 flex-col gap-2 pb-[max(0.25rem,env(safe-area-inset-bottom,0px))]">
          <Button
            type="button"
            size="lg"
            disabled={run.running}
            className="w-full"
            onClick={() => void run.handleRun()}
          >
            {run.running ? "运行中…" : "Run Workflow"}
          </Button>
          <WorkflowRunOutput
            lastResult={run.lastResult}
            showVizHint={false}
            onDismissVizHint={() => run.setShowVizHint(false)}
            onTestRun={() => void run.handleRun()}
            compact
          />
        </div>
      </div>
    </div>
  );
}
