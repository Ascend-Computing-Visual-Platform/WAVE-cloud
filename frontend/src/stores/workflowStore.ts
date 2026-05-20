import type { Edge, Node } from "@xyflow/react";
import { create } from "zustand";
import { flowToSpec, specToFlow } from "@/lib/workflowAdapter";
import type { RFNodeData } from "@/types/workflow";
import type { WorkflowSpec } from "@/types/workspace";

type State = {
  workflow: WorkflowSpec;
  nodes: Node<RFNodeData>[];
  edges: Edge[];
  sidebarOpen: boolean;
  pendingPrompt: string;
  setWorkflow: (wf: WorkflowSpec) => void;
  syncFromFlow: (nodes: Node<RFNodeData>[], edges: Edge[]) => void;
  setSidebarOpen: (open: boolean) => void;
  setPendingPrompt: (text: string) => void;
  takePendingPrompt: () => string;
  sendFromCanvas: (text: string) => void;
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
  setWorkflow: (wf) => {
    const { nodes, edges } = specToFlow(wf);
    set({ workflow: wf, nodes, edges });
  },
  syncFromFlow: (nodes, edges) => {
    const workflow = flowToSpec(nodes, edges);
    set({ nodes, edges, workflow });
  },
  setSidebarOpen: (open) => set({ sidebarOpen: open }),
  setPendingPrompt: (text) => set({ pendingPrompt: text }),
  takePendingPrompt: () => {
    const text = get().pendingPrompt;
    if (text) set({ pendingPrompt: "" });
    return text;
  },
  sendFromCanvas: (text) => set({ pendingPrompt: text, sidebarOpen: true }),
}));

export function getWorkflowSnapshot() {
  const { workflow, nodes, edges } = useWorkflowStore.getState();
  return flowToSpec(nodes, edges) ?? workflow;
}
