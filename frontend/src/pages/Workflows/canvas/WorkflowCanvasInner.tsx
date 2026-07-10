import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  Background,
  Panel,
  ReactFlow,
  applyEdgeChanges,
  applyNodeChanges,
  type Edge,
  type Node,
} from "@xyflow/react";
import { toast } from "sonner";
import { saveWorkflow } from "@/api/workflowChat";
import {
  buildAutoConnectedEdges,
  EMPTY_ID,
  INPUT_ID,
  OUTPUT_ID,
  isWorkflowStepNode,
} from "@/lib/workflowAdapter";
import { copyWorkflowShareUrl } from "@/lib/uiFeedback";
import {
  captureWorkflowSnapshot,
  parseWorkflowSnapshot,
} from "@/lib/workflowSnapshot";
import { DiscardUnsavedChangesDialog } from "@/components/dialogs/DiscardUnsavedChangesDialog";
import { useWorkflowStore, useWorkflowDirty } from "@/stores/workflowStore";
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
import { WorkflowRunSidebar } from "../run/WorkflowRunSidebar";
import { WorkflowCanvasProvider } from "./WorkflowCanvasProvider";
import {
  appendWorkflowVersion,
  formatDraftSavedTitle,
  getSavedByLabel,
  type WorkflowVersionEntry,
} from "./panels/workflowVersionHistory";
import {
  WORKFLOW_CANVAS_PALETTE,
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
  const dirty = useWorkflowDirty();
  const issueCount = useMemo(() => countWorkflowStepIssues(nodes), [nodes]);

  const suppressPaneClickRef = useRef(false);

  const [showJson, setShowJson] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showRun, setShowRun] = useState(false);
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

  const onNodesChange = useCallback(
    (changes: Parameters<typeof applyNodeChanges>[0]) => {
      const { nodes, edges, setFlowNodes } = useWorkflowStore.getState();
      const isActiveDrag = changes.some(
        (change) => change.type === "position" && change.dragging === true,
      );
      const nextNodes = applyNodeChanges(changes, nodes) as Node<RFNodeData>[];
      // 拖拽过程中仅更新节点坐标，跳过 spec 转换与历史记录，
      // 避免每次鼠标移动触发所有节点重渲染导致卡顿
      if (isActiveDrag) {
        setFlowNodes(nextNodes);
        return;
      }
      commitFlow(nextNodes, edges);
    },
    [commitFlow],
  );

  const onEdgesChange = useCallback(
    (changes: Parameters<typeof applyEdgeChanges>[0]) => {
      const { nodes, edges } = useWorkflowStore.getState();
      commitFlow(nodes, applyEdgeChanges(changes, edges));
    },
    [commitFlow],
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
    const lastStep = nextNodes.filter((n) => isWorkflowStepNode(n)).pop();
    if (lastStep) {
      nextEdges.push({ id: `e-in-${id}`, source: INPUT_ID, target: id });
      nextEdges.push({ id: `e-out-${id}`, source: id, target: OUTPUT_ID });
    }
    commitFlow(selectSingleWorkflowNode(nextNodes, id), nextEdges);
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
            nodes={nodes}
            edges={edges}
            nodeTypes={workflowCanvasNodeTypes}
            edgeTypes={workflowCanvasEdgeTypes}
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
                  onClick={() =>
                    addBlock(
                      WORKFLOW_CANVAS_PALETTE[0].type,
                      WORKFLOW_CANVAS_PALETTE[0].label,
                    )
                  }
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
