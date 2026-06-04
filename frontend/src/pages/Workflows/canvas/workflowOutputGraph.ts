import type { Edge, Node } from "@xyflow/react";
import type { RFNodeData } from "@/types/workflow";
import type { WorkflowSpec } from "@/types/workspace";
import { formatStepOutputRef, getDirectPredecessorStepIds } from "./workflowPortBinding";
import { getStepDefinition } from "./workflowStepSchemas";

const OUTPUT_NODE_ID = "$outputs";

export type WorkflowOutputFieldItem = WorkflowSpec["outputs"][number];

function isWorkflowStepNode(node: Pick<Node<RFNodeData>, "type">): boolean {
  return node.type === "workflow" || node.type === "workflowStep";
}

export type OutputNodePortItem = {
  ref: string;
  label: string;
  icon: string;
  stepLabel: string;
  outputName: string;
};

/** 直接连到 Outputs 节点的上游步骤。 */
export function getUpstreamStepsForOutputNode(
  nodes: Node<RFNodeData>[],
  edges: Edge[],
): Node<RFNodeData>[] {
  const predecessorIds = getDirectPredecessorStepIds(OUTPUT_NODE_ID, edges);
  return predecessorIds
    .map((id) => nodes.find((n) => n.id === id))
    .filter((n): n is Node<RFNodeData> => Boolean(n && isWorkflowStepNode(n)));
}

/** 上游步骤透传到 Outputs 的端口。 */
export function getOutputNodeExposedPorts(
  nodes: Node<RFNodeData>[],
  edges: Edge[],
): OutputNodePortItem[] {
  const items: OutputNodePortItem[] = [];
  for (const node of getUpstreamStepsForOutputNode(nodes, edges)) {
    const def = getStepDefinition(node.data.blockType, node.data.label);
    const stepLabel = node.data.stepName ?? node.data.label ?? node.id;
    for (const output of def.outputs) {
      items.push({
        ref: formatStepOutputRef(node.id, output.name),
        label: output.label,
        icon: output.icon,
        stepLabel,
        outputName: output.name,
      });
    }
  }
  return items;
}

/** 根据上游连线自动生成 workflow.outputs（透传）。 */
export function buildWorkflowOutputsFromGraph(
  nodes: Node<RFNodeData>[],
  edges: Edge[],
): WorkflowOutputFieldItem[] {
  const ports = getOutputNodeExposedPorts(nodes, edges);
  if (!ports.length) return [];

  return ports.map((p) => ({
    type: "JsonField",
    name: `${p.stepLabel}.${p.outputName}`,
    selector: p.ref,
  }));
}

export function isPassthroughOutputField(
  field: WorkflowOutputFieldItem,
  autoSelectors: Set<string>,
): boolean {
  const sel = field.selector?.trim();
  return Boolean(sel && autoSelectors.has(sel));
}

/** 合并透传字段与用户手动添加的字段。 */
export function mergePassthroughAndManualOutputs(
  auto: WorkflowOutputFieldItem[],
  current: WorkflowOutputFieldItem[],
): WorkflowOutputFieldItem[] {
  const autoSelectors = new Set(
    auto.map((o) => o.selector?.trim()).filter((s): s is string => Boolean(s)),
  );
  const manual = current.filter((f) => !isPassthroughOutputField(f, autoSelectors));
  return [...auto, ...manual];
}

export function hasOutputNodeUpstreamConnection(edges: Edge[]): boolean {
  return getDirectPredecessorStepIds(OUTPUT_NODE_ID, edges).length > 0;
}

/** 画布节点/连线变化时，将直连上游步骤的输出端口合并进 workflow.outputs。 */
export function syncOutputsWithUpstreamGraph(
  nodes: Node<RFNodeData>[],
  edges: Edge[],
  current: WorkflowOutputFieldItem[],
): WorkflowOutputFieldItem[] {
  const auto = buildWorkflowOutputsFromGraph(nodes, edges);
  return mergePassthroughAndManualOutputs(auto, current);
}
