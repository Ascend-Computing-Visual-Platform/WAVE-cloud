import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { runInference } from "@/api/deploy";
import { validateWorkflow } from "@/api/workflow";
import { buildSubgraphToStep } from "@/lib/workflowStepSubgraph";
import { workflowSpecToValidateBody } from "@/lib/workflowRunBody";
import { useWorkflowStore } from "@/stores/workflowStore";

export function useWorkflowStepTest(nodeId: string) {
  const { t } = useTranslation("workflows");
  const [running, setRunning] = useState(false);
  const [lastResultJson, setLastResultJson] = useState<string | null>(null);

  const runStepTest = useCallback(async () => {
    const { nodes, edges, runSelectedFile, runPreviewUrl } = useWorkflowStore.getState();
    if (!runSelectedFile && !runPreviewUrl) {
      toast.error(t("stepTestNoMedia"));
      return null;
    }

    const subgraph = buildSubgraphToStep(nodes, edges, nodeId);
    if (!subgraph || subgraph.steps.length === 0) {
      toast.error(t("validationIssues", { count: 1 }));
      return null;
    }

    setRunning(true);
    try {
      const body = workflowSpecToValidateBody(subgraph);
      const validation = await validateWorkflow(body);
      if (!validation.valid) {
        toast.error(
          validation.errors?.length
            ? validation.errors.join("；")
            : t("validationIssues", { count: 1 }),
        );
        return null;
      }

      if (runSelectedFile) {
        const res = await runInference(runSelectedFile);
        const json = JSON.stringify(
          { valid: true, stepCount: subgraph.steps.length, predictions: res.predictions },
          null,
          2,
        );
        setLastResultJson(json);
        toast.success(t("stepTestSuccess"));
        return json;
      }

      const json = JSON.stringify(
        { valid: true, stepCount: subgraph.steps.length, note: "URL preview — inference skipped" },
        null,
        2,
      );
      setLastResultJson(json);
      toast.success(t("stepTestSuccess"));
      return json;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("loadFailed"));
      return null;
    } finally {
      setRunning(false);
    }
  }, [nodeId, t]);

  return { running, lastResultJson, runStepTest, clearResult: () => setLastResultJson(null) };
}
