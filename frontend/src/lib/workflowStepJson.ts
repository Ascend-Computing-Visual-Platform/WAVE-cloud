import type { Edge, Node } from "@xyflow/react";
import { workflowToEditorDocument } from "@/lib/workflowEditorJson";
import type { RFNodeData } from "@/types/workflow";
import type { WorkflowSpec } from "@/types/workspace";
import type { WorkflowPortRefItem } from "@/pages/Workflows/canvas/workflowPortRefs";

export type WorkflowJsonInspectorPayload =
  | { type: "input_ref"; ref: string; label: string }
  | { type: "output_port"; name: string; ref: string; label: string }
  | { type: "field_binding"; field: string; value: string }
  | { type: "step"; step: Record<string, unknown>; nodeId: string };

export function formatWorkflowJsonPayload(payload: WorkflowJsonInspectorPayload): string {
  return JSON.stringify(payload, null, 2);
}

export function inputRefPayload(item: WorkflowPortRefItem): WorkflowJsonInspectorPayload {
  return { type: "input_ref", ref: item.ref, label: item.label };
}

export function outputPortPayload(item: WorkflowPortRefItem): WorkflowJsonInspectorPayload {
  return {
    type: "output_port",
    name: item.outputName ?? item.label,
    ref: item.ref,
    label: item.label,
  };
}

export function fieldBindingPayload(field: string, value: string): WorkflowJsonInspectorPayload {
  return { type: "field_binding", field, value };
}

function findEditorStepForNode(
  nodeId: string,
  workflow: WorkflowSpec,
  nodes: Node<RFNodeData>[],
  edges: Edge[],
): { doc: ReturnType<typeof workflowToEditorDocument>; step?: Record<string, unknown>; node?: Node<RFNodeData> } {
  const doc = workflowToEditorDocument(workflow, nodes, edges);
  const node = nodes.find((n) => n.id === nodeId);
  const stepIndex = workflow.steps.findIndex(
    (s) =>
      node?.data.label === s.name ||
      node?.data.blockType === s.type ||
      node?.data.stepName === s.name,
  );
  const step =
    stepIndex >= 0
      ? (doc.steps?.[stepIndex] as Record<string, unknown> | undefined)
      : undefined;
  return { doc, step, node };
}

export function buildStepJsonPayload(
  nodeId: string,
  workflow: WorkflowSpec,
  nodes: Node<RFNodeData>[],
  edges: Edge[],
): WorkflowJsonInspectorPayload {
  const { doc, step, node } = findEditorStepForNode(nodeId, workflow, nodes, edges);
  const uiPosition = doc.metadata?.ui?.nodes?.[nodeId];

  return {
    type: "step",
    nodeId,
    step: {
      ...(step ?? {
        type: node?.data.blockType,
        name: node?.data.label,
        inputs: node?.data.inputs,
        outputs: node?.data.outputs,
      }),
      _ui: uiPosition ? { position: uiPosition } : undefined,
    },
  };
}

/** 工具栏 JSON：完整步骤定义（spec + 画布 inputs/outputs + UI 位置） */
export function buildFullStepJsonString(
  nodeId: string,
  workflow: WorkflowSpec,
  nodes: Node<RFNodeData>[],
  edges: Edge[],
): string {
  const { doc, step, node } = findEditorStepForNode(nodeId, workflow, nodes, edges);
  if (!node) return "{}";

  const payload = {
    id: nodeId,
    type: node.data.blockType,
    name: node.data.label ?? node.data.stepName,
    stepName: node.data.stepName,
    category: node.data.category,
    inputs: node.data.inputs ?? {},
    outputs: node.data.outputs ?? {},
    workflow: {
      version: workflow.version,
      inputs: workflow.inputs,
    },
    specStep: step ?? null,
    ui: doc.metadata?.ui?.nodes?.[nodeId] ?? null,
  };

  return JSON.stringify(payload, null, 2);
}
