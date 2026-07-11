import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ScrollAreaX } from "@/components/ui/scroll-area";
import { copyWorkflowShareUrl } from "@/lib/uiFeedback";
import { useWorkflowDirty } from "@/stores/workflowStore";
import { WorkflowCanvas } from "./canvas/WorkflowCanvas";
import { WorkflowPreviewPanel } from "./run/WorkflowPreviewPanel";

export function WorkflowMainColumn({
  workflowUrl,
  workflowTitle,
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
  const { t } = useTranslation("workflows");
  const { t: tc } = useTranslation("common");
  const [mode, setMode] = useState<"preview" | "editor">("editor");
  const navigate = useNavigate();
  const dirty = useWorkflowDirty();

  const handleRunFromAnywhere = () => {
    void copyWorkflowShareUrl(workflowUrl);
    toast.info(t("shareLinkCopied"));
  };

  const handleShare = () => {
    void copyWorkflowShareUrl(workflowUrl);
  };

  const handleTitleClick = () => {
    setMode("editor");
    toast.success(t("switchedToEditor"));
  };

  const handleDeploy = () => {
    void navigate("/deploy");
  };

  return (
    <div className="flex h-full min-h-0 w-full flex-col overflow-hidden bg-background">
      <div className="flex shrink-0 flex-wrap items-center justify-center gap-y-2 bg-background px-4 py-3 md:min-h-12 md:justify-start md:py-1.5">
        <style>{`
          .artifact-bar-scroll::-webkit-scrollbar { height: 2px; }
          .artifact-bar-scroll::-webkit-scrollbar-track { background: transparent; }
          .artifact-bar-scroll::-webkit-scrollbar-thumb { background-color: #d1d5db; border-radius: 9999px; }
        `}</style>

        {onToggleChat && (
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            data-ai-assistant-btn="true"
            className="mr-2 rounded-lg"
            aria-label={chatOpen ? t("collapseSidebar") : t("expandSidebar")}
            onClick={onToggleChat}
          >
            <i className="fas fa-table-columns text-sm" />
          </Button>
        )}

        <ScrollAreaX className="artifact-bar-scroll hidden min-w-65 flex-1 md:flex">
          <div className="flex items-center gap-1">
            <div className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg text-sm font-medium transition-colors bg-muted text-foreground">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="gap-1.5 bg-transparent px-3 py-1.5 font-medium"
                onClick={handleTitleClick}
              >
                <i className="fas fa-diagram-project fa-fw text-xs text-muted-foreground" />
                {workflowTitle}
              </Button>
            </div>
            {dirty ? (
              <span className="shrink-0 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-medium text-amber-800">
                {t("unsaved")}
              </span>
            ) : null}
          </div>
        </ScrollAreaX>

        <div className="flex flex-1 shrink-0 items-center gap-2 md:ml-auto md:flex-none md:pl-4">
          <div className="hidden h-9 items-center overflow-hidden rounded-full bg-muted/30 p-0.5 md:flex">
            <Button
              type="button"
              variant={mode === "preview" ? "tonal" : "ghost"}
              size="sm"
              className="h-full rounded-full px-3 text-xs"
              onClick={() => setMode("preview")}
            >
              <i className="far fa-play text-[10px] text-foreground" />
              {t("preview")}
            </Button>
            <Button
              type="button"
              variant={mode === "editor" ? "tonal" : "ghost"}
              size="sm"
              className="h-full rounded-full px-3 text-xs"
              onClick={() => setMode("editor")}
            >
              <i className="far fa-pencil text-[10px] text-foreground" />
              {t("editor")}
            </Button>
          </div>

          <Button
            type="button"
            variant="tonal"
            size="icon-xs"
            title={t("runFromAnywhere")}
            className="hidden rounded-lg md:flex"
            onClick={handleRunFromAnywhere}
          >
            <i className="far fa-mobile text-sm" />
          </Button>

          <Button
            type="button"
            variant="tonal"
            size="icon-xs"
            title={tc("share")}
            className="hidden rounded-lg md:flex"
            aria-label={tc("share")}
            onClick={handleShare}
          >
            <i className="far fa-share-nodes text-sm" />
          </Button>

          <Button
            type="button"
            variant="default"
            size="sm"
            className="gap-1.5"
            onClick={handleDeploy}
          >
            <i className="far fa-rocket text-[10px]" />
            {t("deploy")}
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
