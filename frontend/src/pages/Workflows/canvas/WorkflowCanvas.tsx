import { useCallback, useMemo, useRef, useState } from "react";
import {
  Background,
  MiniMap,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  addEdge,
  applyEdgeChanges,
  applyNodeChanges,
  reconnectEdge,
  useReactFlow,
  type Connection,
  type Edge,
  type FinalConnectionState,
  type HandleType,
  type Node,
  type OnConnect,
  type OnConnectEnd,
  type XYPosition,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { toast } from "sonner";
import { saveWorkflow } from "@/api/workflowChat";
import { buildAutoConnectedEdges } from "@/lib/workflowAdapter";
import { copyWorkflowShareUrl } from "@/lib/uiFeedback";
import {
  captureWorkflowSnapshot,
  parseWorkflowSnapshot,
} from "@/lib/workflowSnapshot";
import {
  EMPTY_ID,
  INPUT_ID,
  OUTPUT_ID,
  isWorkflowStepNode,
  workflowStepNodeId,
} from "@/lib/workflowAdapter";
import { DiscardUnsavedChangesDialog } from "@/components/dialogs/DiscardUnsavedChangesDialog";
import { useWorkflowStore, useWorkflowDirty } from "@/stores/workflowStore";
import type { RFNodeData } from "@/types/workflow";
import { cn } from "@/lib/utils";
import { WorkflowCanvasToolbar } from "./WorkflowCanvasToolbar";
import { WorkflowCanvasControls } from "./WorkflowCanvasControls";
import { useWorkflowCanvasHistory } from "./useWorkflowCanvasHistory";
import {
  loadBuilderAssistMode,
  type BuilderAssistMode,
} from "./builderAssist";
import { ConnectionGhostNode } from "./nodes/ConnectionGhostNode";
import { EmptyPromptNode } from "./nodes/EmptyPromptNode";
import { WorkflowConnectionLine } from "./edges/WorkflowConnectionLine";
import { WorkflowEdge } from "./edges/WorkflowEdge";
import { WorkflowHistoryPanel } from "./panels/WorkflowHistoryPanel";
import { WorkflowInputNode } from "./nodes/WorkflowInputNode";
import { WorkflowJsonPanel } from "./panels/WorkflowJsonPanel";
import { WorkflowStepNode } from "./nodes/WorkflowStepNode";
import { countWorkflowStepIssues, createStepNodeData } from "./workflowStepSchemas";
import { WorkflowOutputNode } from "./nodes/WorkflowOutputNode";
import { WorkflowRunSidebar } from "../run/WorkflowRunSidebar";
import type { WorkflowCanvasActions } from "./canvasContext";
import { WorkflowCanvasProvider } from "./WorkflowCanvasProvider";
import type { WorkflowBlockItem } from "./workflowBlockCatalog";
import {
  appendWorkflowVersion,
  formatDraftSavedTitle,
  getSavedByLabel,
  type WorkflowVersionEntry,
} from "./panels/workflowVersionHistory";
import {
  GHOST_EDGE_ID,
  GHOST_NODE_ID,
  addWorkflowBlockAt,
  addWorkflowBlockSplitEdge,
  createGhostNode,
  createGhostNodeForEdgeSplit,
  createPendingEdge,
  flowMidpoint,
  ghostAnchorPosition,
  isGhostConnection,
  removeWorkflowStep,
  stripGhostFromFlow,
  isValidWorkflowCanvasConnection,
  type PendingConnectionSource,
} from "./workflowCanvasConnection";

const nodeTypes = {
  workflow: WorkflowStepNode,
  workflowStep: WorkflowStepNode,
  workflowInput: WorkflowInputNode,
  workflowOutput: WorkflowOutputNode,
  emptyPrompt: EmptyPromptNode,
  connectionGhost: ConnectionGhostNode,
};

const edgeTypes = {
  workflow: WorkflowEdge,
};

const PALETTE = [
  { type: "roboflow_core/object_detection@v1", label: "Object Detection" },
  { type: "roboflow_core/filter@v1", label: "Filter" },
];

function CanvasInner({
  workflowUrl,
  onOpenConfigure,
}: {
  workflowUrl: string;
  onOpenConfigure?: () => void;
}) {
  const nodes = useWorkflowStore((s) => s.nodes);
  const edges = useWorkflowStore((s) => s.edges);
  const workflow = useWorkflowStore((s) => s.workflow);
  const syncFromFlow = useWorkflowStore((s) => s.syncFromFlow);
  const setWorkflow = useWorkflowStore((s) => s.setWorkflow);
  const markWorkflowSaved = useWorkflowStore((s) => s.markWorkflowSaved);
  const setSidebarOpen = useWorkflowStore((s) => s.setSidebarOpen);
  const discardWorkflowChanges = useWorkflowStore((s) => s.discardWorkflowChanges);
  const dirty = useWorkflowDirty();
  const issueCount = useMemo(() => countWorkflowStepIssues(nodes), [nodes]);

  const { screenToFlowPosition } = useReactFlow();
  const nodeIdSeq = useRef(0);
  /** 拖线松开会触发 pane click；短暂抑制以免刚弹出的 Add Block 被立刻关闭 */
  const suppressPaneClickRef = useRef(false);

  const [showJson, setShowJson] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showRun, setShowRun] = useState(false);
  const [locked, setLocked] = useState(false);
  const [showMinimap, setShowMinimap] = useState(true);
  const [assistMode, setAssistMode] = useState<BuilderAssistMode>(loadBuilderAssistMode);
  const [discardOpen, setDiscardOpen] = useState(false);

  const { past, future, commitFlow, undo, redo, clearHistory } =
    useWorkflowCanvasHistory(nodes, edges, syncFromFlow);

  const applyAssistEdges = useCallback(
    (nextNodes: Node<RFNodeData>[], nextEdges: Edge[], mode: BuilderAssistMode) => {
      if (mode !== "auto") return nextEdges;
      const wired = buildAutoConnectedEdges(nextNodes);
      return wired.length ? wired : nextEdges;
    },
    [],
  );

  const recordVersionAfterSave = useCallback(() => {
    const savedAt = new Date().toISOString();
    appendWorkflowVersion(workflowUrl, {
      label: formatDraftSavedTitle(savedAt),
      savedAt,
      savedBy: getSavedByLabel(),
      snapshot: captureWorkflowSnapshot(workflow, nodes, edges),
    });
  }, [workflowUrl, workflow, nodes, edges]);

  const onNodesChange = useCallback(
    (changes: Parameters<typeof applyNodeChanges>[0]) => {
      commitFlow(applyNodeChanges(changes, nodes) as Node<RFNodeData>[], edges);
    },
    [nodes, edges, commitFlow],
  );

  const onEdgesChange = useCallback(
    (changes: Parameters<typeof applyEdgeChanges>[0]) => {
      commitFlow(nodes, applyEdgeChanges(changes, edges));
    },
    [nodes, edges, commitFlow],
  );

  const dismissGhost = useCallback(() => {
    suppressPaneClickRef.current = false;
    const { nodes, edges } = useWorkflowStore.getState();
    const stripped = stripGhostFromFlow(nodes, edges);
    commitFlow(stripped.nodes, stripped.edges);
  }, [commitFlow]);

  const placeGhost = useCallback(
    (flowPoint: XYPosition, source: PendingConnectionSource) => {
      const { nodes, edges } = useWorkflowStore.getState();
      const stripped = stripGhostFromFlow(nodes, edges);
      commitFlow(
        [...stripped.nodes, createGhostNode(ghostAnchorPosition(flowPoint), source)],
        [...stripped.edges, createPendingEdge(source)],
      );
    },
    [commitFlow],
  );

  const deleteWorkflowStep = useCallback(
    (stepId: string) => {
      suppressPaneClickRef.current = false;
      const { nodes, edges } = useWorkflowStore.getState();
      const next = removeWorkflowStep(nodes, edges, stepId);
      commitFlow(next.nodes, next.edges);
      toast.success("已删除块");
    },
    [commitFlow],
  );

  const addBlockFromPicker = useCallback(
    (block: WorkflowBlockItem, anchor?: { x: number; y: number }) => {
      const { nodes, edges } = useWorkflowStore.getState();
      const ghost = nodes.find((n) => n.id === GHOST_NODE_ID);
      const pending = ghost?.data.pendingSource;
      if (!pending) return;

      suppressPaneClickRef.current = true;
      nodeIdSeq.current += 1;
      const stepData = createStepNodeData(block);
      const newId = workflowStepNodeId(stepData.stepName ?? block.label, nodeIdSeq.current);
      const position = anchor
        ? ghostAnchorPosition(anchor)
        : (ghost?.position ?? { x: 0, y: 0 });

      const splitEdgeId = ghost?.data.splitEdgeId;
      const pendingTarget = ghost?.data.pendingTarget;

      const next =
        splitEdgeId && pendingTarget
          ? addWorkflowBlockSplitEdge(nodes, edges, {
              edgeId: splitEdgeId,
              type: block.type,
              label: block.label,
              position,
              newId,
            })
          : addWorkflowBlockAt(nodes, edges, {
              type: block.type,
              label: block.label,
              position,
              connectFrom: pending.nodeId,
              newId,
              outputId: OUTPUT_ID,
            });
      if (!next) return;

      const wiredEdges = applyAssistEdges(next.nodes, next.edges, assistMode);
      commitFlow(next.nodes, wiredEdges);
      window.setTimeout(() => {
        suppressPaneClickRef.current = false;
      }, 0);
      if (assistMode === "quick") {
        toast.info("已插入块；可在 Builder Assist 中选择 Auto 以应用自动连线");
      }
    },
    [commitFlow, assistMode, applyAssistEdges],
  );

  const insertBlockOnEdge = useCallback(
    (edgeId: string) => {
      if (locked) return;
      const edge = edges.find((e) => e.id === edgeId);
      if (!edge || edge.id === GHOST_EDGE_ID) return;
      const sourceNode = nodes.find((n) => n.id === edge.source);
      const targetNode = nodes.find((n) => n.id === edge.target);
      if (!sourceNode || !targetNode) return;

      const stripped = stripGhostFromFlow(nodes, edges);
      const mid = flowMidpoint(sourceNode.position, targetNode.position);
      const withoutEdge = stripped.edges.filter((e) => e.id !== edgeId);
      commitFlow(
        [...stripped.nodes, createGhostNodeForEdgeSplit(mid, edge)],
        withoutEdge,
      );
    },
    [locked, nodes, edges, commitFlow],
  );

  const canvasActions: WorkflowCanvasActions = {
    addBlockFromPicker,
    dismissGhost,
    deleteWorkflowStep,
    insertBlockOnEdge,
  };

  const onConnectStart = useCallback(() => {
    const { nodes, edges } = useWorkflowStore.getState();
    const stripped = stripGhostFromFlow(nodes, edges);
    if (
      stripped.nodes.length !== nodes.length ||
      stripped.edges.length !== edges.length
    ) {
      commitFlow(stripped.nodes, stripped.edges);
    }
  }, [commitFlow]);

  const onConnectEnd = useCallback<OnConnectEnd>(
    (event, state) => {
      if (state.isValid) return;
      if (!state.fromNode) return;

      const source: PendingConnectionSource = {
        nodeId: state.fromNode.id,
        handleId: state.fromHandle?.id ?? null,
      };
      const flowPoint = screenToFlowPosition({
        x: (event as MouseEvent).clientX,
        y: (event as MouseEvent).clientY,
      });
      placeGhost(flowPoint, source);
      suppressPaneClickRef.current = true;
      window.setTimeout(() => {
        suppressPaneClickRef.current = false;
      }, 0);
    },
    [placeGhost, screenToFlowPosition],
  );

  const onConnect: OnConnect = useCallback(
    (conn: Connection) => {
      if (isGhostConnection(conn)) return;
      const stripped = stripGhostFromFlow(nodes, edges);
      const rawEdges = addEdge(conn, stripped.edges);
      if (assistMode === "quick") {
        commitFlow(stripped.nodes, rawEdges);
        toast.info("已连接；切换到 Auto 可一键串联各步骤");
        return;
      }
      commitFlow(
        stripped.nodes,
        applyAssistEdges(stripped.nodes, rawEdges, assistMode),
      );
    },
    [nodes, edges, commitFlow, assistMode, applyAssistEdges],
  );

  const onReconnect = useCallback(
    (oldEdge: Edge, newConnection: Connection) => {
      const stripped = stripGhostFromFlow(nodes, edges);
      if (
        oldEdge.id === GHOST_EDGE_ID &&
        newConnection.target &&
        !isGhostConnection(newConnection)
      ) {
        commitFlow(
          stripped.nodes,
          reconnectEdge(oldEdge, newConnection, stripped.edges),
        );
        return;
      }
      if (oldEdge.id !== GHOST_EDGE_ID) {
        commitFlow(
          stripped.nodes,
          reconnectEdge(oldEdge, newConnection, stripped.edges),
        );
      }
    },
    [nodes, edges, commitFlow],
  );

  const onReconnectEnd = useCallback(
    (
      event: MouseEvent | TouchEvent,
      edge: Edge,
      _handleType: HandleType,
      state: FinalConnectionState,
    ) => {
      if (state.isValid || edge.id !== GHOST_EDGE_ID) return;
      const source: PendingConnectionSource = {
        nodeId: edge.source,
        handleId: edge.sourceHandle ?? null,
      };
      const client =
        event instanceof MouseEvent
          ? { x: event.clientX, y: event.clientY }
          : {
              x: event.changedTouches[0]?.clientX ?? 0,
              y: event.changedTouches[0]?.clientY ?? 0,
            };
      placeGhost(screenToFlowPosition(client), source);
    },
    [placeGhost, screenToFlowPosition],
  );

  const isValidConnection = useCallback(
    (connection: Connection | Edge) => isValidWorkflowCanvasConnection(connection),
    [],
  );

  const addBlock = (type: string, label: string) => {
    nodeIdSeq.current += 1;
    const id = `step-${nodeIdSeq.current}`;
    const nextNodes = nodes.filter((n) => n.id !== EMPTY_ID);
    const block = { type, label };
    nextNodes.push({
      id,
      type: "workflowStep",
      position: { x: -80 + nextNodes.length * 40, y: 100 },
      data: createStepNodeData(block),
    });
    const nextEdges = [...edges];
    const lastStep = nextNodes.filter((n) => isWorkflowStepNode(n)).pop();
    if (lastStep) {
      nextEdges.push({ id: `e-in-${id}`, source: INPUT_ID, target: id });
      nextEdges.push({ id: `e-out-${id}`, source: id, target: OUTPUT_ID });
    }
    commitFlow(nextNodes, nextEdges);
  };

  const handleAutoLayout = () => {
    const nextEdges = buildAutoConnectedEdges(nodes);
    if (!nextEdges.length) {
      toast.error("请先添加至少一个处理块");
      return;
    }
    commitFlow(nodes, nextEdges);
    toast.success("已按顺序自动连接各步骤");
  };

  const handleAssistModeChange = (mode: BuilderAssistMode) => {
    setAssistMode(mode);
    if (mode === "auto") {
      handleAutoLayout();
    } else if (mode === "quick") {
      toast.info("Quick 模式：显示建议，需手动切换到 Auto 应用连线");
    }
  };

  const handleRestoreVersion = useCallback((entry: WorkflowVersionEntry) => {
    try {
      const { workflow: wf, nodes: n, edges: e } = parseWorkflowSnapshot(entry.snapshot);
      useWorkflowStore.setState({
        workflow: wf,
        nodes: n,
        edges: e,
        savedSnapshot: captureWorkflowSnapshot(wf, n, e),
      });
      clearHistory();
      setShowHistory(false);
      toast.success("已恢复到此版本");
    } catch {
      toast.error("无法恢复该版本");
    }
  }, [clearHistory]);

  const handleConfigure = () => {
    if (onOpenConfigure) {
      onOpenConfigure();
      return;
    }
    setSidebarOpen(true);
    toast.success("配置侧栏已打开");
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
      markWorkflowSaved();
      recordVersionAfterSave();
      toast.success("已保存");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "保存失败");
    }
  };

  const handlePublish = async () => {
    try {
      await saveWorkflow(workflowUrl, workflow);
      markWorkflowSaved();
      recordVersionAfterSave();
      await copyWorkflowShareUrl(workflowUrl);
      toast.success("已保存并复制分享链接");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "发布失败");
    }
  };


  const onPaneClick = useCallback(() => {
    if (suppressPaneClickRef.current) return;
    const { nodes } = useWorkflowStore.getState();
    if (nodes.some((n) => n.id === GHOST_NODE_ID)) {
      dismissGhost();
    }
  }, [dismissGhost]);

  const flowLocked = locked;

  return (
    <div className="workflow-canvas-shell">
      <div className="workflow-canvas-area relative h-full min-h-0">
        <WorkflowCanvasProvider value={canvasActions}>
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            defaultEdgeOptions={{ type: "workflow" }}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={flowLocked ? undefined : onConnect}
            onConnectStart={flowLocked ? undefined : onConnectStart}
            onConnectEnd={flowLocked ? undefined : onConnectEnd}
            onPaneClick={flowLocked ? undefined : onPaneClick}
            onReconnect={flowLocked ? undefined : onReconnect}
            onReconnectEnd={flowLocked ? undefined : onReconnectEnd}
            isValidConnection={flowLocked ? undefined : isValidConnection}
            connectionLineComponent={flowLocked ? undefined : WorkflowConnectionLine}
            edgesReconnectable={!flowLocked}
            nodesDraggable={!flowLocked}
            nodesConnectable={!flowLocked}
            elementsSelectable={!flowLocked}
            panOnDrag={!flowLocked}
            zoomOnScroll={!flowLocked}
            fitView
            proOptions={{ hideAttribution: true }}
          >
            <Background color="var(--border)" gap={16} />

            <Panel position="top-left" className="left-4! top-4! m-0!">
              <div className="pointer-events-auto flex min-w-0 flex-col gap-2">
                <div className="workflow-panel flex min-w-0 items-center gap-3 px-3 py-2">
                  <p className="flex min-w-0 flex-1 items-center text-xs text-muted-foreground">
                    <button
                      type="button"
                      className="min-w-0 truncate font-normal text-primary hover:underline"
                      onClick={handleCopyApiHint}
                    >
                      Serverless API
                    </button>
                    <button
                      type="button"
                      className="ml-1.5 text-destructive"
                      title="复制推理端点"
                      onClick={handleCopyApiHint}
                    >
                      <i className="far fa-exclamation-triangle text-sm" aria-hidden />
                    </button>
                  </p>
                  <button
                    type="button"
                    className="workflow-icon-btn"
                    aria-label="配置工作流"
                    onClick={handleConfigure}
                  >
                    <i className="far fa-gear text-sm" aria-hidden />
                  </button>
                  <button
                    type="button"
                    className={cn(
                      "flex size-8 items-center justify-center rounded-full transition-colors",
                      showJson
                        ? "bg-secondary text-secondary-foreground"
                        : "text-muted-foreground hover:bg-[var(--state-hover)] hover:text-foreground",
                    )}
                    aria-label={showJson ? "隐藏 JSON 面板" : "显示 JSON 面板"}
                    aria-pressed={showJson}
                    onClick={() => setShowJson((v) => !v)}
                  >
                    <i className="far fa-code text-sm" aria-hidden />
                  </button>
                </div>
                <button
                  type="button"
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-none ring-1 ring-border transition-colors hover:bg-[var(--primary-interactive-hover)]"
                  onClick={() => addBlock(PALETTE[0]!.type, PALETTE[0]!.label)}
                  aria-label="添加块"
                >
                  <i className="far fa-plus" aria-hidden />
                </button>
              </div>
            </Panel>

            <WorkflowCanvasToolbar
              issueCount={issueCount}
              showHistory={showHistory}
              showRun={showRun}
              assistMode={assistMode}
              flowLocked={flowLocked}
              dirty={dirty}
              onToggleHistory={() => {
                setShowRun(false);
                setShowHistory((v) => !v);
              }}
              onToggleRun={() => {
                setShowHistory(false);
                setShowRun((v) => !v);
              }}
              onAssistModeChange={handleAssistModeChange}
              onSave={() => void onSave()}
              onPublish={() => void handlePublish()}
              onDiscard={() => setDiscardOpen(true)}
            />

            <WorkflowCanvasControls
              locked={locked}
              onLockedChange={setLocked}
              showMinimap={showMinimap}
              onShowMinimapChange={setShowMinimap}
              canUndo={past.length > 0}
              canRedo={future.length > 0}
              onUndo={undo}
              onRedo={redo}
              onAutoLayout={handleAutoLayout}
            />

            {showMinimap ? (
              <MiniMap position="bottom-right" className="mb-4! mr-4! rounded-lg!" />
            ) : null}
          </ReactFlow>
        </WorkflowCanvasProvider>

        {showHistory ? (
          <WorkflowHistoryPanel
            workflowUrl={workflowUrl}
            onClose={() => setShowHistory(false)}
            onRestore={handleRestoreVersion}
          />
        ) : null}
        {showJson ? (
          <WorkflowJsonPanel
            workflow={workflow}
            nodes={nodes}
            edges={edges}
            setWorkflow={setWorkflow}
            syncFromFlow={syncFromFlow}
            onClose={() => setShowJson(false)}
          />
        ) : null}
      </div>
      {showRun ? <WorkflowRunSidebar onClose={() => setShowRun(false)} /> : null}

      <DiscardUnsavedChangesDialog
        open={discardOpen}
        onOpenChange={setDiscardOpen}
        onDiscard={() => {
          discardWorkflowChanges();
          clearHistory();
        }}
      />
    </div>
  );
}

export function WorkflowCanvas({
  workflowUrl,
  onOpenConfigure,
}: {
  workflowUrl: string;
  onOpenConfigure?: () => void;
}) {
  return (
    <ReactFlowProvider>
      <CanvasInner workflowUrl={workflowUrl} onOpenConfigure={onOpenConfigure} />
    </ReactFlowProvider>
  );
}
