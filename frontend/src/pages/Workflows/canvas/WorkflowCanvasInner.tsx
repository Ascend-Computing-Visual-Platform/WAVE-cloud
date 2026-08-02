import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Background,
  MiniMap,
  Panel,
  ReactFlow,
  applyEdgeChanges,
  applyNodeChanges,
  useReactFlow,
  type Edge,
  type Node,
} from "@xyflow/react";
import { toast } from "sonner";
import {
  publishWorkflowToMarketplace,
  saveWorkflow,
} from "@/api/workflowChat";
import { apiErrorMessage } from "@/api/client";
import {
  buildAutoConnectedEdges,
  EMPTY_ID,
  flowToSpec,
  INPUT_ID,
  OUTPUT_ID,
} from "@/lib/workflowAdapter";
import {
  captureWorkflowSnapshot,
  parseWorkflowSnapshot,
} from "@/lib/workflowSnapshot";
import { workflowToEditorDocument } from "@/lib/workflowEditorJson";
import { DiscardUnsavedChangesDialog } from "@/components/dialogs/DiscardUnsavedChangesDialog";
import { useWorkflowStore } from "@/stores/workflowStore";
import type { RFNodeData } from "@/types/workflow";
import type { WorkflowSpec } from "@/types/workspace";
import { cn } from "@/lib/utils";
import { useResolvedTheme } from "@/hooks/useResolvedTheme";
import { WorkflowCanvasToolbar } from "./WorkflowCanvasToolbar";
import { WorkflowCanvasControls } from "./WorkflowCanvasControls";
import {
  cloneFlowSnapshot,
  useWorkflowCanvasHistory,
  type FlowSnapshot,
} from "./useWorkflowCanvasHistory";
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
import { layoutWorkflowNodes } from "./workflowCanvasLayout";

function minimapNodeColor(node: Node<RFNodeData>) {
  switch (node.type) {
    case "workflowInput":
      return "#16a34a";
    case "workflowOutput":
      return "#2563eb";
    case "trainingPipeline":
      return "#d97706";
    case "emptyPrompt":
      return "#64748b";
    default:
      return "#7c3aed";
  }
}

export function WorkflowCanvasInner({
  workflowUrl,
  onOpenConfigure,
}: {
  workflowUrl: string;
  onOpenConfigure?: () => void;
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
  const setFlowNodes = useWorkflowStore((s) => s.setFlowNodes);
  const setFlowEdges = useWorkflowStore((s) => s.setFlowEdges);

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
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [assistMode, setAssistMode] = useState<BuilderAssistMode>(loadBuilderAssistMode);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [jsonInspector, setJsonInspector] = useState<{
    title: string;
    value: string;
  } | null>(null);

  const { past, future, commitFlow, undo, redo, clearHistory } =
    useWorkflowCanvasHistory(syncFromFlow);

  const applyAssistEdges = useCallback(
    (nextNodes: Node<RFNodeData>[], nextEdges: Edge[], mode: BuilderAssistMode) => {
      if (mode !== "auto") return nextEdges;
      const wired = buildAutoConnectedEdges(nextNodes);
      return wired.length ? wired : nextEdges;
    },
    [],
  );

  const recordVersionAfterSave = useCallback((savedWorkflow: WorkflowSpec) => {
    const current = useWorkflowStore.getState();
    const savedAt = new Date().toISOString();
    appendWorkflowVersion(workflowUrl, {
      label: formatDraftSavedTitle(savedAt),
      savedAt,
      savedBy: getSavedByLabel(),
      snapshot: captureWorkflowSnapshot(
        savedWorkflow,
        current.nodes,
        current.edges,
      ),
    });
  }, [workflowUrl]);

  const rf = useReactFlow();
  const dragStartSnapshotRef = useRef<FlowSnapshot | null>(null);

  const onNodesChange = useCallback(
    (changes: Parameters<typeof applyNodeChanges>[0]) => {
      const protectedIds = new Set([INPUT_ID, OUTPUT_ID, EMPTY_ID]);
      const safeChanges = changes.filter(
        (change) =>
          change.type !== "remove" || !protectedIds.has(change.id),
      );
      if (!safeChanges.length) return;

      const current = useWorkflowStore.getState();
      const nextNodes = applyNodeChanges(
        safeChanges,
        current.nodes,
      ) as Node<RFNodeData>[];
      const isActiveDrag = changes.some(
        (change) => change.type === "position" && change.dragging === true,
      );
      if (isActiveDrag) {
        if (!dragStartSnapshotRef.current) {
          dragStartSnapshotRef.current = cloneFlowSnapshot(
            current.workflow,
            current.nodes,
            current.edges,
          );
        }
        setDragging(true);
        setFlowNodes(nextNodes);
        return;
      }

      const dragEnded = safeChanges.some(
        (change) => change.type === "position" && change.dragging === false,
      );
      if (dragEnded && dragStartSnapshotRef.current) {
        const beforeDrag = dragStartSnapshotRef.current;
        dragStartSnapshotRef.current = null;
        setDragging(false);
        commitFlow(nextNodes, current.edges, beforeDrag);
        return;
      }

      const changesWorkflow = safeChanges.some(
        (change) =>
          change.type === "add"
          || change.type === "remove"
          || change.type === "replace"
          || change.type === "position",
      );
      if (changesWorkflow) {
        commitFlow(nextNodes, current.edges);
      } else {
        // Selection and measured dimensions belong to the canvas only.
        setFlowNodes(nextNodes);
      }
    },
    [commitFlow, setFlowNodes],
  );

  const onEdgesChange = useCallback(
    (changes: Parameters<typeof applyEdgeChanges>[0]) => {
      const current = useWorkflowStore.getState();
      const nextEdges = applyEdgeChanges(
        changes,
        current.edges,
      );
      const changesWorkflow = changes.some(
        (change) =>
          change.type === "add"
          || change.type === "remove"
          || change.type === "replace",
      );
      if (changesWorkflow) {
        commitFlow(current.nodes, nextEdges);
      } else {
        setFlowEdges(nextEdges);
      }
    },
    [commitFlow, setFlowEdges],
  );

  useEffect(() => {
    const handleHistoryShortcut = (event: KeyboardEvent) => {
      if (locked || (!event.ctrlKey && !event.metaKey)) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, [contenteditable='true']")) return;

      const key = event.key.toLowerCase();
      const wantsUndo = key === "z" && !event.shiftKey;
      const wantsRedo = key === "y" || (key === "z" && event.shiftKey);
      if (wantsUndo && past.length) {
        event.preventDefault();
        undo();
      } else if (wantsRedo && future.length) {
        event.preventDefault();
        redo();
      }
    };

    window.addEventListener("keydown", handleHistoryShortcut);
    return () => window.removeEventListener("keydown", handleHistoryShortcut);
  }, [future.length, locked, past.length, redo, undo]);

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
    const current = useWorkflowStore.getState();
    const nextNodes = layoutWorkflowNodes(current.nodes, current.edges);
    const changed = commitFlow(nextNodes, current.edges);
    window.requestAnimationFrame(() => {
      void rf.fitView({
        padding: 0.18,
        minZoom: 0.2,
        maxZoom: 1.1,
        duration: 320,
      });
    });
    toast.success(
      changed ? t("toast.autoLayoutApplied") : t("toast.layoutAlreadyTidy"),
    );
  };

  const handleAssistModeChange = (mode: BuilderAssistMode) => {
    setAssistMode(mode);
    if (mode === "auto") {
      const current = useWorkflowStore.getState();
      const nextEdges = buildAutoConnectedEdges(current.nodes);
      if (!nextEdges.length) {
        toast.error(t("toast.addBlockFirst"));
        return;
      }
      commitFlow(current.nodes, nextEdges);
      toast.success(t("toast.autoConnected"));
    } else if (mode === "quick") {
      toast.info(t("toast.quickModeHint"));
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

  const persistCurrentWorkflow = useCallback(async () => {
    const current = useWorkflowStore.getState();
    const semanticSpec = flowToSpec(
      current.nodes,
      current.workflow.inputs ?? [],
      current.workflow.outputs ?? [],
    );
    const document = workflowToEditorDocument(
      semanticSpec,
      current.nodes,
      current.edges,
    );
    await saveWorkflow(workflowUrl, document);
    useWorkflowStore.setState({ workflow: document });
    markWorkflowSaved();
    recordVersionAfterSave(document);
    return document;
  }, [markWorkflowSaved, recordVersionAfterSave, workflowUrl]);

  const onSave = async () => {
    if (saving || publishing) return;
    setSaving(true);
    try {
      await persistCurrentWorkflow();
      toast.success(t("toast.saved"));
    } catch (e) {
      toast.error(apiErrorMessage(e, t("toast.saveFailed")));
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async () => {
    if (saving || publishing) return;
    setPublishing(true);
    try {
      await persistCurrentWorkflow();
      await publishWorkflowToMarketplace(workflowUrl);
      toast.success(t("toast.publishedToMarketplace"));
    } catch (e) {
      toast.error(apiErrorMessage(e, t("toast.publishFailed")));
    } finally {
      setPublishing(false);
    }
  };

  const flowLocked = locked;

  return (
    <div className="workflow-canvas-shell">
      <div className="workflow-canvas-area relative h-full min-h-0">
        <WorkflowCanvasProvider value={canvasActions}>
          <ReactFlow
            nodes={nodes}
            edges={edges}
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
            panOnDrag
            selectionOnDrag={false}
            zoomOnScroll
            zoomOnPinch
            zoomOnDoubleClick
            minZoom={0.2}
            maxZoom={2}
            fitView
            fitViewOptions={{ padding: 0.18, minZoom: 0.2, maxZoom: 1.1 }}
            proOptions={{ hideAttribution: true }}
            colorMode={resolvedTheme}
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
              saving={saving}
              publishing={publishing}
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
              <MiniMap
                position="bottom-right"
                className="workflow-minimap mb-4! mr-4!"
                pannable
                zoomable
                zoomStep={8}
                nodeColor={minimapNodeColor}
                nodeStrokeColor="var(--background)"
                nodeStrokeWidth={3}
                nodeBorderRadius={6}
                bgColor="var(--surface-container-high)"
                maskColor="color-mix(in srgb, var(--background) 58%, transparent)"
                maskStrokeColor="var(--primary)"
                maskStrokeWidth={2}
                ariaLabel={t("canvas.minimapAria")}
              />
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
