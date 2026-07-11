import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  Background,
  Panel,
  ReactFlow,
  applyEdgeChanges,
  applyNodeChanges,
  useReactFlow,
  type Edge,
  type Node,
} from "@xyflow/react";
import { toast } from "sonner";
import { saveWorkflow } from "@/api/workflowChat";
import {
  buildAutoConnectedEdges,
  EMPTY_ID,
} from "@/lib/workflowAdapter";
import { copyWorkflowShareUrl } from "@/lib/uiFeedback";
import {
  captureWorkflowSnapshot,
  parseWorkflowSnapshot,
} from "@/lib/workflowSnapshot";
import { DiscardUnsavedChangesDialog } from "@/components/dialogs/DiscardUnsavedChangesDialog";
import { useWorkflowStore } from "@/stores/workflowStore";
import type { RFNodeData } from "@/types/workflow";
import { cn } from "@/lib/utils";
import { useResolvedTheme } from "@/hooks/useResolvedTheme";
import { WorkflowCanvasToolbar } from "./WorkflowCanvasToolbar";
import { WorkflowCanvasControls } from "./WorkflowCanvasControls";
import { useWorkflowCanvasHistory } from "./useWorkflowCanvasHistory";
import {
  loadBuilderAssistMode,
  type BuilderAssistMode,
} from "./builderAssist";
import { WorkflowConnectionLine } from "./edges/WorkflowConnectionLine";
import { WorkflowHistoryPanel } from "./panels/WorkflowHistoryPanel";
import { WorkflowJsonPanel } from "./panels/WorkflowJsonPanel";
import { WorkflowJsonInspectorPanel } from "./panels/WorkflowJsonInspectorPanel";
import { countWorkflowStepIssues, createStepNodeData } from "./workflowStepSchemas";
import { AddBlockPicker } from "./AddBlockPicker";
import type { WorkflowBlockItem } from "./workflowBlockCatalog";
import { WorkflowRunSidebar } from "../run/WorkflowRunSidebar";
import { WorkflowCanvasProvider } from "./WorkflowCanvasProvider";
import {
  appendWorkflowVersion,
  formatDraftSavedTitle,
  getSavedByLabel,
  type WorkflowVersionEntry,
} from "./panels/workflowVersionHistory";
import {
  workflowCanvasEdgeTypes,
  workflowCanvasNodeTypes,
} from "./workflowCanvasFlowTypes";
import { useWorkflowCanvasBlockActions } from "./useWorkflowCanvasBlockActions";
import { useWorkflowCanvasConnect } from "./useWorkflowCanvasConnect";
import { selectSingleWorkflowNode } from "./workflowCanvasConnection";

export function WorkflowCanvasInner({
  workflowUrl,
  onOpenConfigure,
  minimap,
}: {
  workflowUrl: string;
  onOpenConfigure?: () => void;
  minimap?: ReactNode;
}) {
  const { t } = useTranslation("workflows");
  const resolvedTheme = useResolvedTheme();
  const nodes = useWorkflowStore((s) => s.nodes);
  const edges = useWorkflowStore((s) => s.edges);
  const workflow = useWorkflowStore((s) => s.workflow);
  const syncFromFlow = useWorkflowStore((s) => s.syncFromFlow);
  const setWorkflow = useWorkflowStore((s) => s.setWorkflow);
  const markWorkflowSaved = useWorkflowStore((s) => s.markWorkflowSaved);
  const setSidebarOpen = useWorkflowStore((s) => s.setSidebarOpen);
  const discardWorkflowChanges = useWorkflowStore((s) => s.discardWorkflowChanges);

  // Track whether a node drag is in progress. State is safe here because
  // the value only toggles at drag start/end, not on every mousemove.
  const [isDragging, setDragging] = useState(false);

  // Replicate useWorkflowDirty but skip expensive JSON.stringify while dragging.
  // During drag we no longer update the Zustand store, so the memo deps below
  // won't change and this won't recompute — the guard is just a safety net.
  const dirtySnapshot = useWorkflowStore((s) => s.savedSnapshot);
  const dirtyWf = useWorkflowStore((s) => s.workflow);
  const dirtyNodes = useWorkflowStore((s) => s.nodes);
  const dirtyEdges = useWorkflowStore((s) => s.edges);
  const dirty = useMemo(() => {
    if (isDragging) return false;
    return dirtySnapshot
      ? captureWorkflowSnapshot(dirtyWf, dirtyNodes, dirtyEdges) !== dirtySnapshot
      : false;
  }, [dirtySnapshot, dirtyWf, dirtyNodes, dirtyEdges, isDragging]);
  const issueCount = useMemo(() => {
    if (isDragging) return 0;
    return countWorkflowStepIssues(nodes);
  }, [nodes, isDragging]);

  const suppressPaneClickRef = useRef(false);

  const [showJson, setShowJson] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showRun, setShowRun] = useState(false);
  const [showBlockPicker, setShowBlockPicker] = useState(false);
  const [locked, setLocked] = useState(false);
  const [showMinimap, setShowMinimap] = useState(true);
  const [assistMode, setAssistMode] = useState<BuilderAssistMode>(loadBuilderAssistMode);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [jsonInspector, setJsonInspector] = useState<{
    title: string;
    value: string;
  } | null>(null);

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

  const rf = useReactFlow();

  // Prevent the Zustand→xyflow sync effect from firing right after we
  // just synced drag-end positions back to Zustand.
  const suppressSyncRef = useRef(false);

  // Sync Zustand → xyflow when nodes/edges change from outside (add block,
  // undo/redo, field edits, etc.). Skipped during active drag and right
  // after drag-end sync.
  useEffect(() => {
    if (isDragging || suppressSyncRef.current) return;
    rf.setNodes(nodes);
    rf.setEdges(edges);
  }, [nodes, edges, rf, isDragging]);

  const onNodesChange = useCallback(
    (changes: Parameters<typeof applyNodeChanges>[0]) => {
      const isActiveDrag = changes.some(
        (change) => change.type === "position" && change.dragging === true,
      );
      setDragging(isActiveDrag);

      if (isActiveDrag) {
        // xyflow manages positions internally during drag — nothing to do.
        return;
      }

      // Drag ended or non-drag change: sync xyflow's internal state to Zustand.
      suppressSyncRef.current = true;
      const { edges: curEdges } = useWorkflowStore.getState();
      commitFlow(rf.getNodes() as Node<RFNodeData>[], curEdges);
      // Reset the suppression flag after this render cycle.
      requestAnimationFrame(() => {
        suppressSyncRef.current = false;
      });
    },
    [commitFlow, rf],
  );

  const onEdgesChange = useCallback(
    (changes: Parameters<typeof applyEdgeChanges>[0]) => {
      suppressSyncRef.current = true;
      commitFlow(
        rf.getNodes() as Node<RFNodeData>[],
        applyEdgeChanges(changes, rf.getEdges()),
      );
      requestAnimationFrame(() => {
        suppressSyncRef.current = false;
      });
    },
    [commitFlow, rf],
  );

  const { canvasActions: blockCanvasActions, dismissGhost, nodeIdSeqRef } =
    useWorkflowCanvasBlockActions({
      locked,
      assistMode,
      commitFlow,
      applyAssistEdges,
      suppressPaneClickRef,
    });

  const canvasActions = useMemo(
    () => ({
      ...blockCanvasActions,
      openJsonInspector: (value: string, title: string) => {
        setJsonInspector({ value, title });
      },
      closeJsonInspector: () => setJsonInspector(null),
    }),
    [blockCanvasActions],
  );

  const {
    onConnectStart,
    onConnectEnd,
    onConnect,
    onReconnect,
    onReconnectEnd,
    isValidConnection,
    onPaneClick,
  } = useWorkflowCanvasConnect({
    nodes,
    edges,
    assistMode,
    commitFlow,
    applyAssistEdges,
    suppressPaneClickRef,
    dismissGhost,
  });

  const addBlock = (type: string, label: string) => {
    const { nodes: currentNodes, edges: currentEdges } = useWorkflowStore.getState();
    nodeIdSeqRef.current += 1;
    const id = `step-${nodeIdSeqRef.current}`;
    const nextNodes = currentNodes.filter((n) => n.id !== EMPTY_ID);
    const block = { type, label };
    nextNodes.push({
      id,
      type: "workflowStep",
      position: { x: -80 + nextNodes.length * 40, y: 100 },
      data: createStepNodeData(block),
    });
    const nextEdges = [...currentEdges];
    commitFlow(selectSingleWorkflowNode(nextNodes, id), nextEdges);
  };

  const handlePickBlock = (block: WorkflowBlockItem) => {
    setShowBlockPicker(false);
    addBlock(block.type, block.label);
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

  const handleRestoreVersion = useCallback(
    (entry: WorkflowVersionEntry) => {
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
    },
    [clearHistory],
  );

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

  const flowLocked = locked;

  return (
    <div className="workflow-canvas-shell">
      <div className="workflow-canvas-area relative h-full min-h-0">
        <WorkflowCanvasProvider value={canvasActions}>
          <ReactFlow
            defaultNodes={nodes}
            defaultEdges={edges}
            nodeTypes={workflowCanvasNodeTypes}
            edgeTypes={workflowCanvasEdgeTypes}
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
            nodeDragThreshold={5}
            panOnDrag={!flowLocked}
            zoomOnScroll={!flowLocked}
            fitView
            proOptions={{ hideAttribution: true }}
            colorMode={resolvedTheme}
            onlyRenderVisibleElements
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
                      title={t("tips.copyInferenceEndpoint")}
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
                  onClick={() => setShowBlockPicker((v) => !v)}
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

            {showMinimap && minimap ? minimap : null}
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
        {jsonInspector ? (
          <WorkflowJsonInspectorPanel
            title={jsonInspector.title}
            value={jsonInspector.value}
            onClose={() => setJsonInspector(null)}
          />
        ) : null}
        {showBlockPicker ? (
          <AddBlockPicker
            onSelect={handlePickBlock}
            onClose={() => setShowBlockPicker(false)}
            className="absolute bottom-4 left-4 top-[84px] z-50"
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
