import type { Edge, Node } from "@xyflow/react";
import { create } from "zustand";
<<<<<<< Updated upstream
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
=======
import {
  flowToWorkflowDefinition,
  workflowDefinitionToFlow,
} from "@/lib/workflowAdapter";
import type { RFNodeData, WorkflowDefinition } from "@/types/workflow";

const DEFAULT_WORKFLOW: WorkflowDefinition = {
  version: "1.0",
  inputs: [{ type: "WorkflowImage", name: "image" }],
  steps: [],
  outputs: [],
};

type WorkflowState = {
  workflow: WorkflowDefinition;
  nodes: Node<RFNodeData>[];
  edges: Edge[];
  setWorkflow: (workflow: WorkflowDefinition) => void;
  setNodes: (nodes: Node<RFNodeData>[]) => void;
  setEdges: (edges: Edge[]) => void;
  syncFromFlow: (nodes: Node<RFNodeData>[], edges: Edge[]) => void;
  updateNode: (id: string, data: Partial<RFNodeData>) => void;
};

export const useWorkflowStore = create<WorkflowState>((set, get) => ({
  workflow: DEFAULT_WORKFLOW,
  nodes: [],
  edges: [],
  setWorkflow: (workflow) => {
    const { nodes, edges } = workflowDefinitionToFlow(workflow);
    set({ workflow, nodes, edges });
  },
  setNodes: (nodes) => {
    const { edges } = get();
    set({
      nodes,
      workflow: flowToWorkflowDefinition(nodes, edges),
    });
  },
  setEdges: (edges) => {
    const { nodes } = get();
    set({
      edges,
      workflow: flowToWorkflowDefinition(nodes, edges),
    });
  },
  syncFromFlow: (nodes, edges) => {
    set({
      nodes,
      edges,
      workflow: flowToWorkflowDefinition(nodes, edges),
    });
  },
  updateNode: (id, data) => {
    const nodes = get().nodes.map((n) =>
      n.id === id ? { ...n, data: { ...n.data, ...data } } : n,
    );
    get().setNodes(nodes);
  },
}));
>>>>>>> Stashed changes
