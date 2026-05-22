import { Link } from "react-router-dom";
import type { WorkflowSummary } from "@/api/workflows";

function WorkflowPreviewThumb({
  inputCount,
  stepCount,
}: {
  inputCount: number;
  stepCount: number;
}) {
  return (
    <div className="relative h-40 w-full rounded-md bg-muted/50">
      <div className="flex h-full flex-col items-center justify-center gap-2 p-3">
        <div className="flex w-[70%] max-w-[200px] items-center gap-2 rounded border border-border bg-background px-2 py-1.5 text-[10px] text-foreground shadow-sm">
          <i className="far fa-download text-muted-foreground" />
          <span className="font-medium">Inputs</span>
          <span className="ml-auto font-mono text-muted-foreground">{inputCount}</span>
        </div>
        <div className="flex w-[70%] max-w-[200px] flex-col items-center gap-1 rounded-lg border border-dashed border-border bg-muted/50 px-3 py-3 text-center text-[10px] text-foreground">
          <span className="font-medium text-foreground">
            {stepCount > 0 ? `${stepCount} 个步骤` : "To Get Started"}
          </span>
          {stepCount === 0 && (
            <span className="text-muted-foreground">Add a Model</span>
          )}
        </div>
        <div className="flex w-[70%] max-w-[200px] items-center gap-2 rounded border border-border bg-background px-2 py-1.5 text-[10px] text-foreground shadow-sm">
          <i className="far fa-upload text-muted-foreground" />
          <span className="font-medium">Outputs</span>
        </div>
      </div>
    </div>
  );
}

export function WorkflowListCard({ workflow }: { workflow: WorkflowSummary }) {
  return (
    <Link
      to={`/workflows/${encodeURIComponent(workflow.url_slug)}`}
      className="group relative flex h-[217px] cursor-pointer flex-col justify-between rounded-md border border-border bg-background shadow-sm transition duration-200 hover:border-border hover:bg-muted/50 hover:shadow-md"
      data-workflow-id={workflow.id}
    >
      <div className="relative flex w-full flex-1 flex-col overflow-hidden rounded-t-md">
        <div className="absolute right-2 top-2 z-20 rounded bg-background/90 p-0.5 opacity-0 transition-opacity group-hover:opacity-100">
          <i className="far fa-star text-muted-foreground" aria-hidden />
        </div>
        <div className="pointer-events-none flex-1 p-2">
          <WorkflowPreviewThumb
            inputCount={workflow.input_count}
            stepCount={workflow.step_count}
          />
        </div>
      </div>
      <div className="flex flex-col gap-2 border-t border-border px-4 py-3">
        <div className="line-clamp-2 text-sm font-medium text-foreground">{workflow.name}</div>
      </div>
    </Link>
  );
}
