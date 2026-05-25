import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { copyWorkflowShareUrl } from "@/lib/uiFeedback";
import { useWorkflowDirty } from "@/stores/workflowStore";
import { WorkflowCanvas } from "./canvas/WorkflowCanvas";
import { WorkflowPreviewPanel } from "./run/WorkflowPreviewPanel";

export function WorkflowMainColumn({
  workflowUrl,
  workflowTitle = "Custom Workflow",
  chatOpen = true,
  onToggleChat,
  onOpenConfigure,
}: {
  workflowUrl: string;
  workflowTitle?: string;
  chatOpen?: boolean;
  onToggleChat?: () => void;
  onOpenConfigure?: () => void;
}) {
  const [mode, setMode] = useState<"preview" | "editor">("editor");
  const navigate = useNavigate();
  const dirty = useWorkflowDirty();

  const handleRunFromAnywhere = () => {
    void copyWorkflowShareUrl(workflowUrl);
    toast.info("分享链接已复制，可在其他环境运行工作流");
  };

  const handleShare = () => {
    void copyWorkflowShareUrl(workflowUrl);
  };

  const handleTitleClick = () => {
    setMode("editor");
    toast.success("已切换到 Editor 模式");
  };

  const handleDeploy = () => {
    void navigate("/deploy");
  };

  return (
    <div className="flex h-full min-h-0 w-full flex-col overflow-hidden bg-background">
      <div className="flex shrink-0 flex-wrap items-center justify-center gap-y-2 border-b border-border bg-background px-4 py-3 md:min-h-12 md:justify-start md:py-1.5">
        <style>{`
          .artifact-bar-scroll::-webkit-scrollbar { height: 2px; }
          .artifact-bar-scroll::-webkit-scrollbar-track { background: transparent; }
          .artifact-bar-scroll::-webkit-scrollbar-thumb { background-color: #d1d5db; border-radius: 9999px; }
        `}</style>

        {onToggleChat && (
          <button
            type="button"
            data-ai-assistant-btn="true"
            className="mr-2 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            aria-label={chatOpen ? "收起侧栏" : "展开侧栏"}
            onClick={onToggleChat}
          >
            <i className="fas fa-table-columns text-sm" />
          </button>
        )}

        <div className="artifact-bar-scroll hidden min-w-[260px] flex-1 items-center gap-1 overflow-x-auto md:flex">
          <div className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg text-sm font-medium transition-colors bg-muted text-foreground">
            <button
              type="button"
              className="flex items-center gap-1.5 bg-transparent px-3 py-1.5 text-inherit"
              onClick={handleTitleClick}
            >
              <i className="fas fa-diagram-project fa-fw text-xs text-muted-foreground" />
              {workflowTitle}
            </button>
          </div>
          {dirty ? (
            <span className="shrink-0 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-medium text-amber-800">
              Unsaved
            </span>
          ) : null}
        </div>

        <div className="flex flex-1 shrink-0 items-center gap-2 md:ml-auto md:flex-none md:pl-4">
          <div className="hidden h-9 items-center overflow-hidden rounded-lg border border-border md:flex">
            <button
              type="button"
              className={`flex h-full items-center gap-1.5 border-r border-border px-3 text-xs font-medium transition-colors last:border-r-0 ${
                mode === "preview"
                  ? "bg-muted text-foreground"
                  : "bg-background text-foreground hover:bg-muted/50"
              }`}
              onClick={() => setMode("preview")}
            >
              <i className="far fa-play text-[10px] text-foreground" />
              Preview
            </button>
            <button
              type="button"
              className={`flex h-full items-center gap-1.5 px-3 text-xs font-medium transition-colors last:border-r-0 ${
                mode === "editor"
                  ? "bg-muted text-foreground"
                  : "bg-background text-foreground hover:bg-muted/50"
              }`}
              onClick={() => setMode("editor")}
            >
              <i className="far fa-pencil text-[10px] text-foreground" />
              Editor
            </button>
          </div>

          <button
            title="Run from Anywhere"
            className="hidden h-8 w-8 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground shadow-none transition-colors hover:bg-muted/50 hover:text-foreground md:flex"
            onClick={handleRunFromAnywhere}
          >
            <i className="far fa-mobile text-sm" />
          </button>

          <button
            title="Share"
            className="hidden h-8 w-8 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground shadow-none transition-colors hover:bg-muted/50 hover:text-foreground md:flex"
            aria-label="Share"
            onClick={handleShare}
          >
            <i className="far fa-share-nodes text-sm" />
          </button>

          <Button
            type="button"
            size="sm"
            className="gap-1.5"
            onClick={handleDeploy}
          >
            <i className="far fa-rocket text-[10px]" />
            Deploy
          </Button>
        </div>
      </div>

      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
        {mode === "preview" ? (
          <WorkflowPreviewPanel workflowTitle={workflowTitle} />
        ) : (
          <WorkflowCanvas
            workflowUrl={workflowUrl}
            onOpenConfigure={onOpenConfigure}
          />
        )}
      </div>

    </div>
  );
}
