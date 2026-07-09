import type { Edge, Node } from "@xyflow/react";
import { create } from "zustand";
import { flowToSpec, specToFlow } from "@/lib/workflowAdapter";
import { syncOutputsWithUpstreamGraph } from "@/pages/Workflows/canvas/workflowOutputGraph";
import {
  captureWorkflowSnapshot,
  isWorkflowSnapshotDirty,
  parseWorkflowSnapshot,
} from "@/lib/workflowSnapshot";
import type { RFNodeData } from "@/types/workflow";
import type { WorkflowSpec } from "@/types/workspace";

type WorkflowOutputField = WorkflowSpec["outputs"][number];

type State = {
  workflow: WorkflowSpec;
  nodes: Node<RFNodeData>[];
  edges: Edge[];
  sidebarOpen: boolean;
  pendingPrompt: string;
  savedSnapshot: string | null;
  runSelectedFile: File | null;
  runPreviewUrl: string | null;
  setWorkflow: (wf: WorkflowSpec) => void;
  /** 仅更新 outputs，不重建画布节点/连线（避免 Output 编辑时重置拓扑或 ghost 状态）。 */
  patchWorkflowOutputs: (outputs: WorkflowOutputField[]) => void;
  syncFromFlow: (nodes: Node<RFNodeData>[], edges: Edge[]) => void;
  /** 拖拽过程中仅更新节点坐标，跳过 spec 转换与历史记录。 */
  setFlowNodes: (nodes: Node<RFNodeData>[]) => void;
  markWorkflowSaved: () => void;
  discardWorkflowChanges: () => void;
  setSidebarOpen: (open: boolean) => void;
  setPendingPrompt: (text: string) => void;
  takePendingPrompt: () => string;
  sendFromCanvas: (text: string) => void;
  setRunMedia: (file: File | null, previewUrl: string | null) => void;
};

export const useWorkflowStore = create<State>((set, get) => ({
  workflow: {
    version: "1.0",
    inputs: [{ type: "WorkflowImage", name: "image" }],
    steps: [],
    outputs: [],
  },
  nodes: [],
  edges: [],
  sidebarOpen: false,
  pendingPrompt: "",
  savedSnapshot: null,
  runSelectedFile: null,
  runPreviewUrl: null,
  setWorkflow: (wf) => {
    const { nodes, edges } = specToFlow(wf);
    set({
      workflow: wf,
      nodes,
      edges,
      savedSnapshot: captureWorkflowSnapshot(wf, nodes, edges),
    });
  },
  patchWorkflowOutputs: (outputs) => {
    const { workflow, nodes, edges } = get();
    const wf = { ...workflow, outputs };
    set({
      workflow: wf,
      savedSnapshot: captureWorkflowSnapshot(wf, nodes, edges),
    });
  },
  syncFromFlow: (nodes, edges) => {
    const { workflow } = get();
    const outputs = syncOutputsWithUpstreamGraph(nodes, edges, workflow.outputs ?? []);
    const nextWorkflow = flowToSpec(nodes, workflow.inputs ?? [], outputs);
    set({ nodes, edges, workflow: nextWorkflow });
  },
  setFlowNodes: (nodes) => set({ nodes }),
  markWorkflowSaved: () => {
    const { workflow, nodes, edges } = get();
    set({ savedSnapshot: captureWorkflowSnapshot(workflow, nodes, edges) });
  },
  discardWorkflowChanges: () => {
    const snap = get().savedSnapshot;
    if (!snap) return;
    const { workflow, nodes, edges } = parseWorkflowSnapshot(snap);
    set({ workflow, nodes, edges });
  },
  setSidebarOpen: (open) => set({ sidebarOpen: open }),
  setPendingPrompt: (text) => set({ pendingPrompt: text }),
  takePendingPrompt: () => {
    const text = get().pendingPrompt;
    if (text) set({ pendingPrompt: "" });
    return text;
  },
  sendFromCanvas: (text) => set({ pendingPrompt: text, sidebarOpen: true }),
  setRunMedia: (file, previewUrl) => set({ runSelectedFile: file, runPreviewUrl: previewUrl }),
}));

export function useWorkflowDirty(): boolean {
  const workflow = useWorkflowStore((s) => s.workflow);
  const nodes = useWorkflowStore((s) => s.nodes);
  const edges = useWorkflowStore((s) => s.edges);
  const savedSnapshot = useWorkflowStore((s) => s.savedSnapshot);
  return isWorkflowSnapshotDirty(savedSnapshot, workflow, nodes, edges);
}

export function getWorkflowSnapshot() {
  const { workflow, nodes, edges } = useWorkflowStore.getState();
  const outputs = syncOutputsWithUpstreamGraph(nodes, edges, workflow.outputs ?? []);
  return flowToSpec(nodes, workflow.inputs ?? [], outputs) ?? workflow;
}
