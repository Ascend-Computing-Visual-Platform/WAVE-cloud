import type { WorkflowBody } from "@/api/workflow";
import type { WorkflowSpec } from "@/types/workspace";

/** Build validate/run API body from the current workflow spec snapshot. */
export function workflowSpecToValidateBody(spec: WorkflowSpec): WorkflowBody {
  return {
    nodes: spec.steps.map((s, i) => ({
      id: s.name || `step-${i}`,
      type: s.type,
      inputs: s.inputs,
      outputs: s.outputs,
    })),
    edges: [],
  };
}
