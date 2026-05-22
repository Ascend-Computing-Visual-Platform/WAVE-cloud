import { useCallback, useRef, useState } from "react";

import {
  Background,
  MiniMap,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  addEdge,
  applyEdgeChanges,
  applyNodeChanges,
  useReactFlow,
  type Connection,
  type Node,
  type OnConnect,
} from "@xyflow/react";

import "@xyflow/react/dist/style.css";

import { toast } from "sonner";

import { saveWorkflow } from "@/api/workflowChat";
import { validateWorkflow, type WorkflowBody } from "@/api/workflow";
import { buildAutoConnectedEdges } from "@/lib/workflowActions";
import { notifyComingSoon, copyWorkflowShareUrl } from "@/lib/uiFeedback";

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

const PALETTE = [
  { type: "roboflow_core/object_detection@v1", label: "Object Detection" },
  { type: "roboflow_core/filter@v1", label: "Filter" },
];

function CanvasControls({
  locked,
  onLockedChange,
  showMinimap,
  onShowMinimapChange,
}: {
  locked: boolean;
  onLockedChange: (v: boolean) => void;
  showMinimap: boolean;
  onShowMinimapChange: (v: boolean) => void;
}) {
  const { zoomIn, zoomOut, fitView, setViewport } = useReactFlow();

  const handleAutoLayout = () => {
    notifyComingSoon("自动布局");
  };

  const handleLockToggle = () => {
    const next = !locked;
    onLockedChange(next);
    toast.info(next ? "画布已锁定" : "画布已解锁");
  };

  const handleZoomReset = () => {
    void setViewport({ x: 0, y: 0, zoom: 1 });
  };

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
          className="flex h-8 w-8 items-center justify-center rounded-md text-gray-600 hover:bg-gray-100"
          aria-label="Auto layout"
          onClick={handleAutoLayout}
        >
          <i className="far fa-sitemap text-sm" />
        </button>
        <div className="mx-1 h-5 w-px bg-gray-200" />
        <button
          className="flex h-8 w-8 items-center justify-center rounded-md text-gray-600 hover:bg-gray-100"
          aria-label="Zoom out"
          onClick={() => void zoomOut()}
        >
          <i className="far fa-minus text-sm" />
        </button>
        <button
          className="flex h-8 w-8 items-center justify-center rounded-md text-gray-600 hover:bg-gray-100"
          aria-label="Reset zoom"
          onClick={handleZoomReset}
        >
          <span className="text-xs font-medium">100%</span>
        </button>
        <button
          className="flex h-8 w-8 items-center justify-center rounded-md text-gray-600 hover:bg-gray-100"
          aria-label="Zoom in"
          onClick={() => void zoomIn()}
        >
          <i className="far fa-plus text-sm" />
        </button>
        <div className="mx-1 h-5 w-px bg-gray-200" />
        <button
          className={`flex h-8 w-8 items-center justify-center rounded-md transition-colors ${
            locked
              ? "bg-violet-100 text-violet-700"
              : "text-gray-600 hover:bg-gray-100"
          }`}
          aria-label={locked ? "Unlock interactions" : "Lock interactions"}
          onClick={handleLockToggle}
        >
          <i className={`far ${locked ? "fa-lock" : "fa-lock-open"} text-sm`} />
        </button>
        <div className="mx-1 h-5 w-px bg-gray-200" />
        <button
          className="flex h-8 w-8 items-center justify-center rounded-md text-gray-600 hover:bg-gray-100"
          aria-label="Fit view"
          onClick={() => void fitView()}
        >
          <i className="far fa-expand text-sm" />
        </button>
        <button
          className={`flex h-8 w-8 items-center justify-center rounded-md transition-colors ${
            showMinimap
              ? "bg-violet-100 text-violet-700"
              : "text-gray-600 hover:bg-gray-100"
          }`}
          aria-label={showMinimap ? "Hide minimap" : "Show minimap"}
          onClick={() => onShowMinimapChange(!showMinimap)}
        >
          <i className="far fa-map text-sm" />
        </button>
      </div>
    </Panel>
  );
}

function CanvasInner({ workflowUrl }: { workflowUrl: string }) {
  const nodes = useWorkflowStore((s) => s.nodes);
  const edges = useWorkflowStore((s) => s.edges);
  const syncFromFlow = useWorkflowStore((s) => s.syncFromFlow);
  const workflow = useWorkflowStore((s) => s.workflow);
  const setSidebarOpen = useWorkflowStore((s) => s.setSidebarOpen);
  const nodeIdSeq = useRef(0);
  const [showJson, setShowJson] = useState(false);
  const [locked, setLocked] = useState(false);
  const [showMinimap, setShowMinimap] = useState(true);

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
    (conn: Connection) => {
      syncFromFlow(nodes, addEdge(conn, edges));
    },
    [nodes, edges, syncFromFlow],
  );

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

  const handleHistory = () => {
    notifyComingSoon("版本历史");
  };

  const handlePlay = async () => {
    const body: WorkflowBody = {
      nodes: workflow.steps.map((s) => ({
        id: s.name,
        type: s.type,
        inputs: s.inputs,
        outputs: s.outputs,
      })),
      edges: edges.map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        sourceHandle: e.sourceHandle ?? undefined,
        targetHandle: e.targetHandle ?? undefined,
      })),
    };
    try {
      const res = await validateWorkflow(body);
      if (res.valid) {
        toast.success("工作流校验通过，可在 Preview 面板试运行");
      } else {
        toast.error(res.errors?.length ? res.errors.join("；") : "工作流校验未通过");
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "校验失败");
    }
  };

  const handleAutoConnect = () => {
    const nextEdges = buildAutoConnectedEdges(nodes);
    if (!nextEdges.length) {
      toast.error("请先添加至少一个处理块");
      return;
    }
    syncFromFlow(nodes, nextEdges);
    toast.success("已按顺序自动连接各步骤");
  };

  const handleConfigure = () => {
    setSidebarOpen(true);
    toast.success("配置侧栏已打开");
  };

  const handleJsonToggle = () => {
    setShowJson((v) => !v);
  };

  const handlePublish = async () => {
    try {
      await saveWorkflow(workflowUrl, workflow);
      await copyWorkflowShareUrl(workflowUrl);
      toast.success("已保存并复制分享链接");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "发布失败");
    }
  };

  const handleCopyApiHint = () => {
    const snippet = `POST ${window.location.origin}/api/deploy/inference`;
    void navigator.clipboard.writeText(snippet).then(
      () => toast.success("Serverless API 地址已复制"),
      () => toast.error("复制失败"),
    );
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
          onConnect={locked ? undefined : onConnect}
          nodesDraggable={!locked}
          nodesConnectable={!locked}
          elementsSelectable={!locked}
          panOnDrag={!locked}
          zoomOnScroll={!locked}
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
                      <button
                        type="button"
                        className="min-w-0 truncate font-normal text-brand hover:underline"
                        onClick={handleCopyApiHint}
                      >
                        Serverless API
                      </button>
                      <button
                        type="button"
                        className="ml-1.5"
                        title="复制推理端点"
                        onClick={handleCopyApiHint}
                      >
                        <i className="far fa-exclamation-triangle text-red-500" />
                      </button>
                    </p>
                    <div className="flex items-center">
                      <button
                        className="flex h-6 w-6 items-center justify-center rounded text-gray-400 hover:bg-gray-100 hover:text-gray-600"
                        aria-label="Configure workflow"
                        onClick={handleConfigure}
                      >
                        <i className="far fa-gear text-sm" />
                      </button>
                      <button
                        className={`flex h-6 w-6 items-center justify-center rounded transition-colors ${
                          showJson
                            ? "bg-violet-100 text-violet-600"
                            : "text-gray-400 hover:bg-gray-100 hover:text-gray-600"
                        }`}
                        aria-label="Show JSON panel"
                        onClick={handleJsonToggle}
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
                    className="relative flex h-8 w-8 items-center justify-center rounded-full bg-gray-100 transition-colors hover:bg-gray-200"
                    aria-label="Version history"
                    onClick={handleHistory}
                  >
                    <i className="far fa-history text-sm text-gray-700" />
                  </button>
                  <button
                    className="relative flex h-8 w-8 items-center justify-center rounded-full bg-gray-100 transition-colors hover:bg-gray-200"
                    aria-label="Run preview"
                    onClick={handlePlay}
                  >
                    <i className="far fa-play text-sm text-gray-700" />
                  </button>
                  <button
                    type="button"
                    className="inline-flex h-8 items-center gap-1.5 rounded-full bg-gray-100 px-3 text-xs font-medium text-gray-700 transition-colors hover:bg-gray-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2"
                    onClick={handleAutoConnect}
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
                    onClick={handlePublish}
                  >
                    Publish
                  </button>
                </div>
              </div>
            </div>
          </Panel>

          {/* JSON panel overlay */}
          {showJson && (
            <Panel position="bottom-left" className="!m-4">
              <div className="pointer-events-auto max-h-[40vh] w-[360px] overflow-auto rounded-xl border border-gray-200 bg-white p-4 shadow-xl">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-medium text-gray-700">Workflow JSON</span>
                  <button
                    type="button"
                    className="flex h-5 w-5 items-center justify-center rounded text-gray-400 hover:text-gray-600"
                    onClick={() => setShowJson(false)}
                  >
                    <i className="far fa-times text-xs" />
                  </button>
                </div>
                <pre className="overflow-auto rounded-lg bg-gray-50 p-3 text-[11px] leading-relaxed text-gray-700">
                  {JSON.stringify(workflow, null, 2)}
                </pre>
              </div>
            </Panel>
          )}

          {/* Bottom-center: custom controls */}
          <CanvasControls
            locked={locked}
            onLockedChange={setLocked}
            showMinimap={showMinimap}
            onShowMinimapChange={setShowMinimap}
          />

          {showMinimap && (
            <MiniMap position="bottom-right" className="!mb-4 !mr-4 !rounded-lg" />
          )}
        </ReactFlow>
      </div>
    </div>
  );
}

export function WorkflowCanvas({ workflowUrl }: { workflowUrl: string }) {
  return (
    <ReactFlowProvider>
      <CanvasInner workflowUrl={workflowUrl} />
    </ReactFlowProvider>
  );
}
