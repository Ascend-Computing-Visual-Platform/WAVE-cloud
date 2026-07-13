import type { Edge, Node } from "@xyflow/react";
import { create } from "zustand";
import type { TrainNodeData, TrainPipelineSpec, PipelineVersion } from "@/types/trainPipeline";

function flowToTrainSpec(
  nodes: Node<TrainNodeData>[],
  edges: Edge[],
  name: string,
): TrainPipelineSpec {
  return {
    version: "1.0",
    name,
    nodes: nodes.map((n) => ({
      id: n.id,
      type: n.type ?? "trainBlock",
      position: n.position,
      data: n.data,
    })),
    edges: edges.map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      sourceHandle: e.sourceHandle ?? undefined,
      targetHandle: e.targetHandle ?? undefined,
    })),
  };
}

function trainSpecToFlow(spec: TrainPipelineSpec) {
  const nodes: Node<TrainNodeData>[] = spec.nodes.map((n) => ({
    id: n.id,
    type: n.type,
    position: n.position,
    data: n.data,
  }));
  const edges: Edge[] = spec.edges.map((e) => ({
    id: e.id,
    source: e.source,
    target: e.target,
    sourceHandle: e.sourceHandle ?? null,
    targetHandle: e.targetHandle ?? null,
  }));
  return { nodes, edges };
}

const STORAGE_KEY = "wave.trainPipelines";

function loadVersions(): PipelineVersion[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed as PipelineVersion[];
    }
    return [];
  } catch {
    return [];
  }
}

function saveVersions(versions: PipelineVersion[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(versions));
}

type State = {
  nodes: Node<TrainNodeData>[];
  edges: Edge[];
  pipelineName: string;
  pipelineSaved: boolean;

  /** Pipeline version history (persisted in localStorage). */
  versions: PipelineVersion[];

  setNodes: (nodes: Node<TrainNodeData>[]) => void;
  setEdges: (edges: Edge[]) => void;
  setPipelineName: (name: string) => void;
  markSaved: () => void;

  addNode: (node: Node<TrainNodeData>) => void;
  updateNodeData: (nodeId: string, data: Partial<TrainNodeData>) => void;
  deleteNode: (nodeId: string) => void;
  loadSpec: (spec: TrainPipelineSpec) => void;
  toSpec: () => TrainPipelineSpec;

  /** Save current pipeline as a new version entry. */
  saveVersion: (label?: string) => PipelineVersion;
  /** Load a specific version into the canvas. */
  loadVersion: (versionId: string) => TrainPipelineSpec | null;
  /** Delete a version. */
  deleteVersion: (versionId: string) => void;
  /** Reload versions from storage. */
  refreshVersions: () => void;
};

export const useTrainCanvasStore = create<State>((set, get) => ({
  nodes: [],
  edges: [],
  pipelineName: "Untitled Pipeline",
  pipelineSaved: false,
  versions: loadVersions(),

  setNodes: (nodes) => set({ nodes }),
  setEdges: (edges) => set({ edges }),
  setPipelineName: (pipelineName) => set({ pipelineName }),
  markSaved: () => set({ pipelineSaved: true }),

  addNode: (node) => {
    const { nodes } = get();
    set({ nodes: [...nodes, node], pipelineSaved: false });
  },

  updateNodeData: (nodeId, data) => {
    const { nodes } = get();
    set({
      nodes: nodes.map((n) =>
        n.id === nodeId ? { ...n, data: { ...n.data, ...data } } : n,
      ),
      pipelineSaved: false,
    });
  },

  deleteNode: (nodeId) => {
    const { nodes, edges } = get();
    set({
      nodes: nodes.filter((n) => n.id !== nodeId),
      edges: edges.filter((e) => e.source !== nodeId && e.target !== nodeId),
      pipelineSaved: false,
    });
  },

  loadSpec: (spec) => {
    const { nodes, edges } = trainSpecToFlow(spec);
    set({
      nodes,
      edges,
      pipelineName: spec.name,
      pipelineSaved: true,
    });
  },

  toSpec: () => {
    const { nodes, edges, pipelineName } = get();
    return flowToTrainSpec(nodes, edges, pipelineName);
  },

  saveVersion: (label) => {
    const { versions, pipelineName } = get();
    const spec = get().toSpec();
    const now = new Date().toISOString();
    const versionNum = versions.filter((v) => v.spec.name === pipelineName).length + 1;
    const entry: PipelineVersion = {
      id: `v-${Date.now()}${Math.random().toString(36).slice(2, 6)}`,
      spec: { ...spec, name: pipelineName },
      savedAt: now,
      label: label || `v${versionNum} · ${now.slice(0, 10)}`,
    };
    const next = [...versions, entry];
    saveVersions(next);
    set({ versions: next, pipelineSaved: true });
    return entry;
  },

  loadVersion: (versionId) => {
    const { versions } = get();
    const entry = versions.find((v) => v.id === versionId);
    if (!entry) return null;
    const { nodes, edges } = trainSpecToFlow(entry.spec);
    set({
      nodes,
      edges,
      pipelineName: entry.spec.name,
      pipelineSaved: true,
    });
    return entry.spec;
  },

  deleteVersion: (versionId) => {
    const { versions } = get();
    const next = versions.filter((v) => v.id !== versionId);
    saveVersions(next);
    set({ versions: next });
  },

  refreshVersions: () => {
    set({ versions: loadVersions() });
  },
}));
