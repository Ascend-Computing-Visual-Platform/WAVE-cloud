import { useCallback, useRef } from "react";
<<<<<<< Updated upstream

import {
  Background,
  MiniMap,
  Panel,
=======
import {
  Background,
  Controls,
  MiniMap,
>>>>>>> Stashed changes
  ReactFlow,
  ReactFlowProvider,
  addEdge,
  applyEdgeChanges,
  applyNodeChanges,
<<<<<<< Updated upstream
  useReactFlow,
=======
>>>>>>> Stashed changes
  type Connection,
  type Node,
  type OnConnect,
} from "@xyflow/react";
<<<<<<< Updated upstream

import "@xyflow/react/dist/style.css";

import { toast } from "sonner";

import { saveWorkflow } from "@/api/workflowChat";

import { EMPTY_ID, INPUT_ID, OUTPUT_ID } from "@/lib/workflowAdapter";

import { useWorkflowStore } from "@/stores/workflowStore";

import type { RFNodeData } from "@/types/workflow";

import { EmptyPromptNode } from "./EmptyPromptNode";

import { WorkflowInputNode } from "./WorkflowInputNode";

import { WorkflowNode } from "./WorkflowNode";

import { WorkflowOutputNode } from "./WorkflowOutputNode";

const nodeTypes = {
  workflow: WorkflowNode,
  workflowInput: WorkflowInputNode,
  workflowOutput: WorkflowOutputNode,
  emptyPrompt: EmptyPromptNode,
};
=======
import "@xyflow/react/dist/style.css";
import { toast } from "sonner";
import { saveWorkflow } from "@/api/workflowChat";
import { useWorkflowStore } from "@/stores/workflowStore";
import type { RFNodeData } from "@/types/workflow";
import { WorkflowNode } from "./WorkflowNode";

const nodeTypes = { workflow: WorkflowNode };
>>>>>>> Stashed changes

const PALETTE = [
  { type: "roboflow_core/object_detection@v1", label: "Object Detection" },
  { type: "roboflow_core/filter@v1", label: "Filter" },
<<<<<<< Updated upstream
];

function CanvasControls() {
  const { zoomIn, zoomOut, fitView } = useReactFlow();

  return (
    <Panel position="bottom-center" className="!mb-4">
      <div className="flex items-center gap-1 rounded-xl border border-gray-200 bg-white px-2 py-1.5 shadow-sm">
        <button
          disabled
          className="flex h-8 w-8 items-center justify-center rounded-md text-gray-600 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40"
          aria-label="Undo"
        >
          <i className="far fa-undo text-sm" />
        </button>
        <button
          disabled
          className="flex h-8 w-8 items-center justify-center rounded-md text-gray-600 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40"
          aria-label="Redo"
        >
          <i className="far fa-redo text-sm" />
        </button>
        <div className="mx-1 h-5 w-px bg-gray-200" />
        <button
          className="flex h-8 w-8 items-center justify-center rounded-md text-gray-600 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40"
          aria-label="Auto layout"
        >
          <i className="far fa-sitemap text-sm" />
        </button>
        <div className="mx-1 h-5 w-px bg-gray-200" />
        <button
          className="flex h-8 w-8 items-center justify-center rounded-md text-gray-600 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40"
          aria-label="Zoom out"
          onClick={() => void zoomOut()}
        >
          <i className="far fa-minus text-sm" />
        </button>
        <button
          className="flex h-8 w-8 items-center justify-center rounded-md text-gray-600 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40"
          aria-label="Zoom in"
          onClick={() => void zoomIn()}
        >
          <i className="far fa-plus text-sm" />
        </button>
        <div className="mx-1 h-5 w-px bg-gray-200" />
        <button
          className="flex h-8 w-8 items-center justify-center rounded-md text-gray-600 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40"
          aria-label="Lock interactions"
        >
          <i className="far fa-lock-open text-sm" />
        </button>
        <div className="mx-1 h-5 w-px bg-gray-200" />
        <button
          className="flex h-8 w-8 items-center justify-center rounded-md text-gray-600 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40"
          aria-label="Fit view"
          onClick={() => void fitView()}
        >
          <i className="far fa-expand text-sm" />
        </button>
        <button
          className="flex h-8 w-8 items-center justify-center rounded-md text-gray-600 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40"
          aria-label="Show minimap"
        >
          <i className="far fa-map text-sm" />
        </button>
      </div>
    </Panel>
  );
}

function CanvasInner({ workflowUrl }: { workflowUrl: string }) {
=======
  { type: "JsonField", label: "Output" },
];

function CanvasInner() {
>>>>>>> Stashed changes
  const nodes = useWorkflowStore((s) => s.nodes);
  const edges = useWorkflowStore((s) => s.edges);
  const syncFromFlow = useWorkflowStore((s) => s.syncFromFlow);
  const workflow = useWorkflowStore((s) => s.workflow);
  const nodeIdSeq = useRef(0);

  const onNodesChange = useCallback(
    (changes: Parameters<typeof applyNodeChanges>[0]) => {
      syncFromFlow(applyNodeChanges(changes, nodes) as Node<RFNodeData>[], edges);
    },
    [nodes, edges, syncFromFlow],
  );

  const onEdgesChange = useCallback(
    (changes: Parameters<typeof applyEdgeChanges>[0]) => {
      syncFromFlow(nodes, applyEdgeChanges(changes, edges));
    },
    [nodes, edges, syncFromFlow],
  );

  const onConnect: OnConnect = useCallback(
<<<<<<< Updated upstream
    (conn: Connection) => {
      syncFromFlow(nodes, addEdge(conn, edges));
=======
    (c: Connection) => {
      syncFromFlow(nodes, addEdge(c, edges));
>>>>>>> Stashed changes
    },
    [nodes, edges, syncFromFlow],
  );

<<<<<<< Updated upstream
  const addBlock = (type: string, label: string) => {
    nodeIdSeq.current += 1;
    const id = `step-${nodeIdSeq.current}`;
    const nextNodes = nodes.filter((n) => n.id !== EMPTY_ID);
    nextNodes.push({
      id,
      type: "workflow",
      position: { x: -80 + nextNodes.length * 40, y: 100 },
      data: { label, blockType: type },
    });
    const nextEdges = [...edges];
    const lastStep = nextNodes.filter((n) => n.type === "workflow").pop();
    if (lastStep) {
      nextEdges.push({ id: `e-in-${id}`, source: INPUT_ID, target: id });
      nextEdges.push({ id: `e-out-${id}`, source: id, target: OUTPUT_ID });
    }
    syncFromFlow(nextNodes, nextEdges);
  };

  const onSave = async () => {
    try {
      await saveWorkflow(workflowUrl, workflow);
      toast.success("Saved");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Save failed");
    }
  };

  return (
    <div className="workflow-builder-v2 relative flex w-full flex-col bg-white h-full min-w-0 flex-1">
      <div className="relative flex-1 border-t border-gray-200 bg-gray-50">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          fitView
          proOptions={{ hideAttribution: true }}
        >
          <Background color="#9ca3af" gap={16} />

          {/* Top-left panel: API info + Add button */}
          <Panel position="top-left" className="!m-4 flex w-full min-w-0 items-start justify-between">
            <div className="min-w-0">
              <div className="pointer-events-auto flex min-w-0 items-center gap-3">
                <div className="flex min-w-0 items-center gap-3 rounded-xl border border-gray-200 bg-white px-3 py-2 shadow-xl">
                  <div className="flex min-w-0 flex-1 flex-row items-center justify-center gap-3 md:justify-start">
                    <p className="flex min-w-0 items-center text-xs text-gray-500">
                      <code className="min-w-0 cursor-pointer truncate font-normal text-brand hover:underline">
                        Serverless API
                      </code>
                      <span className="ml-1.5 cursor-pointer">
                        <i className="far fa-exclamation-triangle text-red-500" />
                      </span>
                    </p>
                    <div className="flex items-center">
                      <button
                        className="flex h-6 w-6 items-center justify-center rounded text-gray-400 hover:bg-gray-100 hover:text-gray-600"
                        aria-label="Configure workflow"
                      >
                        <i className="far fa-gear text-sm" />
                      </button>
                      <button
                        className="flex h-6 w-6 items-center justify-center rounded text-gray-400 hover:bg-gray-100 hover:text-gray-600"
                        aria-label="Show JSON panel"
                      >
                        <i className="far fa-code text-sm" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <div className="pointer-events-auto mt-3 flex w-fit flex-col gap-2">
              <button
                className="flex h-10 w-10 items-center justify-center rounded-full bg-gray-900 text-white shadow-xl ring-1 ring-black/10 transition-colors hover:bg-gray-700"
                onClick={() => addBlock(PALETTE[0]!.type, PALETTE[0]!.label)}
                aria-label="Add block"
              >
                <i className="far fa-plus" />
              </button>
            </div>
          </Panel>

          {/* Top-right panel: History, Play, Auto, Save, Publish */}
          <Panel position="top-right" className="!m-4">
            <div className="flex flex-shrink-0 flex-col items-end gap-2">
              <div className="pointer-events-auto flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-3 py-2 shadow-sm">
                <div className="flex items-center gap-2">
                  <button
                    className="relative flex h-8 w-8 items-center justify-center rounded-full bg-gray-100 transition-colors hover:bg-gray-200 disabled:cursor-not-allowed disabled:opacity-40"
                    aria-expanded="false"
                  >
                    <i className="far fa-history text-sm text-gray-700" />
                  </button>
                  <button
                    className="relative flex h-8 w-8 items-center justify-center rounded-full bg-gray-100 transition-colors hover:bg-gray-200"
                    aria-expanded="false"
                  >
                    <i className="far fa-play text-sm text-gray-700" />
                  </button>
                  <button
                    type="button"
                    className="inline-flex h-8 items-center gap-1.5 rounded-full bg-gray-100 px-3 text-xs font-medium text-gray-700 transition-colors hover:bg-gray-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2"
                  >
                    <i className="far fa-link text-xs text-gray-700" />
                    <span>Auto</span>
                    <i className="far fa-chevron-down text-[10px] text-gray-400" />
                  </button>
                  <div className="h-8 w-px shrink-0 bg-gray-300" aria-hidden="true" />
                  <button
                    type="button"
                    className="btn2 xsmall secondary relative"
                    onClick={() => void onSave()}
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    className="btn2 xsmall secondary relative"
                    disabled
                  >
                    Publish
                  </button>
                </div>
              </div>
            </div>
          </Panel>

          {/* Bottom-center: custom controls */}
          <CanvasControls />

          <MiniMap
            position="bottom-right"
            className="!rounded-lg !mb-4 !mr-4"
          />
        </ReactFlow>
=======
  async function onSave() {
    try {
      const res = await saveWorkflow(workflow);
      toast.success(`已保存 (${res.id.slice(0, 8)}…)`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "保存失败");
    }
  }

  function addBlock(item: (typeof PALETTE)[0]) {
    nodeIdSeq.current += 1;
    const id = `step-${item.label}-${nodeIdSeq.current}`;
    const newNode: Node<RFNodeData> = {
      id,
      position: { x: 200 + nodes.length * 40, y: 100 + nodes.length * 30 },
      data: { label: item.label, type: item.type, config: { type: item.type, name: item.label } },
      type: "workflow",
    };
    syncFromFlow([...nodes, newNode], edges);
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-[var(--color-border)] px-4 py-2">
        <span className="text-sm font-medium">工作流画布</span>
        <button
          type="button"
          className="rounded-[var(--radius-sm)] bg-[var(--color-brand)] px-3 py-1.5 text-xs text-white"
          onClick={() => void onSave()}
        >
          保存
        </button>
      </div>
      <div className="flex min-h-0 flex-1">
        <div className="w-48 shrink-0 overflow-y-auto border-r border-[var(--color-border)] p-2">
          <p className="mb-2 text-xs font-semibold text-[var(--color-text-muted)]">组件库</p>
          {PALETTE.map((p) => (
            <button
              key={p.type}
              type="button"
              className="mb-1 block w-full rounded-[var(--radius-sm)] border border-[var(--color-border)] px-2 py-2 text-left text-xs hover:border-[var(--color-brand)]"
              onClick={() => addBlock(p)}
            >
              {p.label}
            </button>
          ))}
        </div>
        <div className="min-h-0 flex-1">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            fitView
            onlyRenderVisibleElements
          >
            <Background />
            <Controls />
            <MiniMap />
          </ReactFlow>
        </div>
>>>>>>> Stashed changes
      </div>
    </div>
  );
}

<<<<<<< Updated upstream
export function WorkflowCanvas({ workflowUrl }: { workflowUrl: string }) {
  return (
    <ReactFlowProvider>
      <CanvasInner workflowUrl={workflowUrl} />
=======
export function WorkflowCanvas() {
  return (
    <ReactFlowProvider>
      <CanvasInner />
>>>>>>> Stashed changes
    </ReactFlowProvider>
  );
}
