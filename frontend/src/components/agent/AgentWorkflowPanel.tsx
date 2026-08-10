import { Link, useNavigate } from "react-router-dom";
import { Skeleton } from "@/components/ui/skeleton";
import { WorkflowCanvas } from "@/pages/Workflows/canvas/WorkflowCanvas";
import { useWorkflowEditorLoad } from "@/pages/Workflows/useWorkflowEditorLoad";

export type AgentWorkflowArtifact = {
  urlSlug: string;
  resourceUrl: string;
  label: string;
};

export function AgentWorkflowPanel({ artifact }: { artifact: AgentWorkflowArtifact }) {
  const navigate = useNavigate();
  const { loading, workflowName } = useWorkflowEditorLoad(artifact.urlSlug);

  return (
    <aside className="flex h-full min-h-0 min-w-0 flex-1 flex-col bg-[var(--surface-container-low)]">
      <div className="flex h-[58px] shrink-0 items-center gap-3 border-b border-border bg-background px-4">
        <span className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-md)] bg-primary/10 text-primary" aria-hidden>
          <i className="far fa-diagram-project" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-foreground">
            {loading ? "正在打开工作流…" : workflowName}
          </p>
          <p className="text-xs text-muted-foreground">AI 已创建草稿 · 可继续编辑</p>
        </div>
        <Link
          to={artifact.resourceUrl}
          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-primary/25 px-3 text-xs font-medium text-primary transition-colors hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          全屏编辑
          <i className="far fa-arrow-up-right-from-square text-[10px]" aria-hidden />
        </Link>
      </div>
      <div className="relative min-h-0 flex-1 overflow-hidden">
        {loading ? (
          <div className="flex h-full items-center justify-center p-8">
            <div className="flex w-full max-w-lg flex-col gap-4">
              <Skeleton className="h-20 w-52 self-center rounded-xl" />
              <Skeleton className="h-px w-2/3 self-center" />
              <Skeleton className="h-20 w-56 self-center rounded-xl" />
            </div>
          </div>
        ) : (
          <WorkflowCanvas
            workflowUrl={artifact.urlSlug}
            onOpenConfigure={() => { void navigate(artifact.resourceUrl); }}
          />
        )}
      </div>
    </aside>
  );
}
