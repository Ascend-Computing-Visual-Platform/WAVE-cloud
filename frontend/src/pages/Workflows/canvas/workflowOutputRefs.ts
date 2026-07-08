import type { Node } from "@xyflow/react";
import { isWorkflowStepNode } from "@/lib/workflowAdapter";
import type { RFNodeData } from "@/types/workflow";
import type { WorkflowSpec } from "@/types/workspace";
import { formatStepOutputRef, parseStepOutputRef } from "./workflowPortBinding";
import { getWorkflowInputRefs, type WorkflowPortRefItem } from "./workflowPortRefs";
import { getBlockColorClass } from "./workflowBlockCatalog";
import { getStepDefinition } from "./workflowStepSchemas";

export type OutputSidePanelSection = {
  id: string;
  label: string;
  icon: string;
  /** 步骤块分类色（`$inputs` 为 `neutral`） */
  accent: string;
  items: WorkflowPortRefItem[];
};

/** 工作流 Outputs 节点右侧可拖拽的全部引用（所有步骤 + 工作流输入）。 */
export function getOutputNodeDraggableRefs(
  nodes: Node<RFNodeData>[],
  workflow: WorkflowSpec,
): WorkflowPortRefItem[] {
  const items: WorkflowPortRefItem[] = [...getWorkflowInputRefs(workflow)];

  for (const node of nodes) {
    if (!isWorkflowStepNode(node)) continue;
    const def = getStepDefinition(node.data.blockType, node.data.label);

    for (const output of def.outputs) {
      items.push({
        ref: formatStepOutputRef(node.id, output.name),
        label: output.label,
        icon: output.icon,
        kind: "upstream_output",
        sourceNodeId: node.id,
        outputName: output.name,
      });
    }

    items.push({
      ref: `${node.id}.*`,
      label: "all_properties",
      icon: def.icon || "far fa-tag",
      kind: "upstream_output",
      sourceNodeId: node.id,
      outputName: "*",
    });
  }

  return items;
}

export function groupOutputNodeDraggableRefs(
  refs: WorkflowPortRefItem[],
  nodes: Node<RFNodeData>[],
): OutputSidePanelSection[] {
  const sections: OutputSidePanelSection[] = [];
  const workflowInputs = refs.filter((r) => r.kind === "workflow_input");

  const byStep = new Map<string, WorkflowPortRefItem[]>();
  for (const ref of refs.filter((r) => r.kind === "upstream_output")) {
    const stepId = ref.sourceNodeId ?? "unknown";
    const list = byStep.get(stepId) ?? [];
    list.push(ref);
    byStep.set(stepId, list);
  }

  for (const [stepId, items] of byStep) {
    const node = nodes.find((n) => n.id === stepId);
    const label =
      node?.data.stepName ??
      node?.data.label ??
      (stepId.replace(/^\$steps\./, "") || stepId);
    sections.push({
      id: stepId,
      label,
      icon: items.find((i) => i.outputName === "*")?.icon ?? "far fa-diagram-project",
      accent: node?.data.blockType
        ? getBlockColorClass(node.data.blockType)
        : "purboflow",
      items,
    });
  }

  if (workflowInputs.length > 0) {
    sections.push({
      id: "$inputs",
      label: "inputs",
      icon: "far fa-circle-down",
      accent: "neutral",
      items: workflowInputs,
    });
  }

  return sections;
}

export function sidePanelSectionIconClass(accent: string): string {
  if (accent === "neutral") return "text-foreground dark:text-muted-foreground";
  if (accent === "blue") return "text-blue-700 dark:text-blue-300";
  if (accent === "purboflow") return "text-purboflow-700 dark:text-purboflow-300";
  return "text-foreground";
}

export type OutputRefChipTone = "image" | "model" | "neutral";

export function refToneForOutputChip(ref: string): OutputRefChipTone {
  if (ref.includes("image") && !ref.includes("predictions")) return "image";
  if (
    ref.includes("predictions") ||
    ref.includes("model") ||
    ref.includes("inference")
  ) {
    return "model";
  }
  return "neutral";
}

const SIDE_PANEL_CHIP_TONE_CLASS: Record<OutputRefChipTone, string> = {
  image:
    "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-300",
  model:
    "border-purboflow-200 bg-purboflow-50 text-purboflow-700 dark:border-purboflow-800 dark:bg-purboflow-950/40 dark:text-purboflow-300",
  neutral:
    "border-[var(--outline-variant)] bg-muted text-foreground dark:border-border dark:bg-muted dark:text-foreground",
};

export function sidePanelInputChipClass(ref: string): string {
  return SIDE_PANEL_CHIP_TONE_CLASS[refToneForOutputChip(ref)];
}

/** 从侧栏拖入时生成 workflow.outputs[].name */
export function outputFieldNameFromSelector(
  ref: string,
  nodes: Node<RFNodeData>[],
): string {
  const trimmed = ref.trim();
  const parsed = parseStepOutputRef(trimmed);
  if (parsed) {
    const node = nodes.find((n) => n.id === parsed.sourceNodeId);
    const stepLabel =
      node?.data.stepName ??
      node?.data.label ??
      parsed.sourceNodeId.replace(/^\$steps\./, "");
    if (parsed.outputName === "*") return `${stepLabel}.all_properties`;
    return `${stepLabel}.${parsed.outputName}`;
  }
  if (trimmed.startsWith("$inputs.")) return trimmed.slice("$inputs.".length);
  return formatOutputRefChipLabel(trimmed);
}

export function formatOutputRefChipLabel(ref: string): string {
  const trimmed = ref.trim();
  if (trimmed.startsWith("$inputs.")) return trimmed.slice("$inputs.".length);
  if (trimmed.startsWith("$steps.")) {
    const body = trimmed.slice("$steps.".length);
    if (body.endsWith(".*")) return body.slice(0, -2) + ".*";
    const dot = body.lastIndexOf(".");
    if (dot >= 0) return `${body.slice(0, dot)}.${body.slice(dot + 1)}`;
    return body;
  }
  return trimmed.replace(/^\$/, "");
}

export function refIconForOutputChip(ref: string): string {
  if (ref.includes("predictions") || ref.includes("mask")) return "far fa-object-intersect";
  if (ref.includes("image") || ref.includes("dataset")) return "far fa-image";
  if (ref.includes("inference_id")) return "far fa-id-badge";
  if (ref.includes("model_id") || ref.includes("model")) return "far fa-diagram-project";
  if (ref.endsWith(".*")) return "far fa-tag";
  return "far fa-plug";
}
