import { useEffect, useState } from "react";
import { listWorkflows } from "@/api/workflows";
import { loadWorkflow } from "@/api/workflowChat";
import { useWorkflowStore } from "@/stores/workflowStore";

export function useWorkflowEditorLoad(workflowUrl: string) {
  const setWorkflow = useWorkflowStore((s) => s.setWorkflow);
  const setWorkflowUrl = useWorkflowStore((s) => s.setWorkflowUrl);
  const [loading, setLoading] = useState(true);
  const [workflowName, setWorkflowName] = useState("Custom Workflow");
  const [folderId, setFolderId] = useState<number | null>(null);

  useEffect(() => {
    setWorkflowUrl(workflowUrl);
  }, [workflowUrl, setWorkflowUrl]);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      setLoading(true);

      try {
        const [wf, list] = await Promise.all([
          loadWorkflow(workflowUrl),
          listWorkflows().catch(() => []),
        ]);

        if (!cancelled) {
          setWorkflow(wf);
          const row = list.find((w) => w.url_slug === workflowUrl);
          setWorkflowName(row?.name ?? "Custom Workflow");
          setFolderId(row?.folder_id ?? null);
        }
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

  return { loading, workflowName, setWorkflowName, folderId };
}
