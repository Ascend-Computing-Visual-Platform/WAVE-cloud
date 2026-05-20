<<<<<<< Updated upstream
export { WorkflowsListPage } from "./WorkflowsListPage";
export { WorkflowEditorPage } from "./WorkflowEditorPage";

=======
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/ResizablePanels";
import { Skeleton } from "@/components/ui/Skeleton";
import { loadWorkflow } from "@/api/workflowChat";
import { useWorkflowStore } from "@/stores/workflowStore";
import { ChatPanel } from "./ChatPanel";
import { WorkflowCanvas } from "./WorkflowCanvas";

export function WorkflowsPage() {
  const [search] = useSearchParams();
  const workflowUrl = search.get("workflowUrl") ?? "custom-workflow";
  const setWorkflow = useWorkflowStore((s) => s.setWorkflow);
  const [loading, setLoading] = useState(true);
  const [mobileTab, setMobileTab] = useState<"chat" | "canvas">("chat");

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setLoading(true);
      try {
        const wf = await loadWorkflow(workflowUrl);
        if (!cancelled) setWorkflow(wf);
      } catch {
        if (!cancelled) {
          setWorkflow({
            version: "1.0",
            inputs: [{ type: "WorkflowImage", name: "image" }],
            steps: [],
            outputs: [],
          });
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [workflowUrl, setWorkflow]);

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-[70vh] w-full" />
      </div>
    );
  }

  return (
    <div className="-m-6 flex h-[calc(100vh-4rem)] flex-col">
      <div className="border-b border-[var(--color-border)] px-6 py-3 md:hidden">
        <div className="flex gap-2">
          <button
            type="button"
            className={`flex-1 rounded-[var(--radius-sm)] py-2 text-sm ${
              mobileTab === "chat" ? "bg-[var(--color-brand)] text-white" : "bg-[var(--color-bg-muted)]"
            }`}
            onClick={() => setMobileTab("chat")}
          >
            聊天
          </button>
          <button
            type="button"
            className={`flex-1 rounded-[var(--radius-sm)] py-2 text-sm ${
              mobileTab === "canvas" ? "bg-[var(--color-brand)] text-white" : "bg-[var(--color-bg-muted)]"
            }`}
            onClick={() => setMobileTab("canvas")}
          >
            画布
          </button>
        </div>
      </div>
      <div className="hidden min-h-0 flex-1 md:block">
        <ResizablePanelGroup orientation="horizontal" className="h-full">
          <ResizablePanel defaultSize={30} className="h-full">
            <ChatPanel />
          </ResizablePanel>
          <ResizableHandle />
          <ResizablePanel defaultSize={70} className="h-full">
            <WorkflowCanvas />
          </ResizablePanel>
        </ResizablePanelGroup>
      </div>
      <div className="min-h-0 flex-1 md:hidden">
        {mobileTab === "chat" ? <ChatPanel /> : <WorkflowCanvas />}
      </div>
    </div>
  );
}
>>>>>>> Stashed changes
