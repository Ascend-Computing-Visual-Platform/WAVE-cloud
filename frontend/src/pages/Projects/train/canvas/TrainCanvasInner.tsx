import { useCallback, useRef, useState } from "react";
import {
  Background,
  Panel,
  ReactFlow,
  applyEdgeChanges,
  applyNodeChanges,
  useReactFlow,
  type Connection,
  type Edge,
  type EdgeChange,
  type Node,
  type NodeChange,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { toast } from "sonner";
import { useResolvedTheme } from "@/hooks/useResolvedTheme";
import { useTrainCanvasStore } from "@/stores/trainCanvasStore";
import type { TrainNodeData } from "@/types/trainPipeline";
import { getTrainBlock } from "./trainBlockRegistry";
import { TrainAddBlockPicker } from "./TrainAddBlockPicker";
import { TrainCanvasToolbar } from "./TrainCanvasToolbar";
import { trainCanvasEdgeTypes, trainCanvasNodeTypes } from "./trainCanvasFlowTypes";

let nodeIdCounter = 0;
function nextNodeId() {
  nodeIdCounter += 1;
  return `train-node-${nodeIdCounter}-${Date.now().toString(36)}`;
}
let edgeIdCounter = 0;
function nextEdgeId() {
  edgeIdCounter += 1;
  return `train-edge-${edgeIdCounter}-${Date.now().toString(36)}`;
}

export function TrainCanvasInner({
  onSave: onSaveCallback,
  hideToolbar = false,
}: {
  onSave?: () => void;
  hideToolbar?: boolean;
}) {
  const resolvedTheme = useResolvedTheme();
  const rf = useReactFlow();

  const nodes = useTrainCanvasStore((s) => s.nodes);
  const edges = useTrainCanvasStore((s) => s.edges);
  const pipelineName = useTrainCanvasStore((s) => s.pipelineName);
  const pipelineSaved = useTrainCanvasStore((s) => s.pipelineSaved);
  const setNodes = useTrainCanvasStore((s) => s.setNodes);
  const setEdges = useTrainCanvasStore((s) => s.setEdges);
  const addNode = useTrainCanvasStore((s) => s.addNode);
  const markSaved = useTrainCanvasStore((s) => s.markSaved);
  const saveVersion = useTrainCanvasStore((s) => s.saveVersion);

  const [showBlockPicker, setShowBlockPicker] = useState(false);

  // Undo/redo
  const undoStackRef = useRef<string[]>([]);
  const redoStackRef = useRef<string[]>([]);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);

  const pushSnapshot = useCallback(() => {
    const snap = JSON.stringify({
      nodes: useTrainCanvasStore.getState().nodes,
      edges: useTrainCanvasStore.getState().edges,
    });
    undoStackRef.current.push(snap);
    if (undoStackRef.current.length > 50) undoStackRef.current.shift();
    redoStackRef.current = [];
    setCanUndo(true);
    setCanRedo(false);
  }, []);

  const handleUndo = useCallback(() => {
    const snap = undoStackRef.current.pop();
    if (!snap) return;
    const current = JSON.stringify({ nodes, edges });
    redoStackRef.current.push(current);
    const parsed: unknown = JSON.parse(snap);
    const { nodes: prevNodes, edges: prevEdges } = parsed as {
      nodes: Node<TrainNodeData>[];
      edges: Edge[];
    };
    setNodes(prevNodes);
    setEdges(prevEdges);
    setCanUndo(undoStackRef.current.length > 0);
    setCanRedo(true);
  }, [nodes, edges, setNodes, setEdges]);

  const handleRedo = useCallback(() => {
    const snap = redoStackRef.current.pop();
    if (!snap) return;
    const current = JSON.stringify({ nodes, edges });
    undoStackRef.current.push(current);
    const parsed: unknown = JSON.parse(snap);
    const { nodes: nextNodes, edges: nextEdges } = parsed as {
      nodes: Node<TrainNodeData>[];
      edges: Edge[];
    };
    setNodes(nextNodes);
    setEdges(nextEdges);
    setCanUndo(true);
    setCanRedo(redoStackRef.current.length > 0);
  }, [nodes, edges, setNodes, setEdges]);

  const handleNodesChange = useCallback(
    (changes: NodeChange<Node<TrainNodeData>>[]) => {
      const structural = changes.some((c) => c.type !== "position");
      if (structural) pushSnapshot();
      setNodes(applyNodeChanges(changes, nodes));
    },
    [nodes, setNodes, pushSnapshot],
  );

  const handleEdgesChange = useCallback(
    (changes: EdgeChange<Edge>[]) => {
      pushSnapshot();
      setEdges(applyEdgeChanges(changes, edges));
    },
    [edges, setEdges, pushSnapshot],
  );

  const handleConnect = useCallback(
    (connection: Connection) => {
      pushSnapshot();
      const newEdge: Edge = {
        id: nextEdgeId(),
        source: connection.source,
        target: connection.target,
        sourceHandle: connection.sourceHandle ?? undefined,
        targetHandle: connection.targetHandle ?? undefined,
        type: "trainEdge",
      };
      setEdges([...edges, newEdge]);
    },
    [edges, setEdges, pushSnapshot],
  );

  const handlePickBlock = useCallback(
    (blockType: string) => {
      const block = getTrainBlock(blockType);
      if (!block) return;

      const viewport = rf.getViewport();
      const centerX = (window.innerWidth / 2 - viewport.x) / viewport.zoom;
      const centerY = (window.innerHeight / 2 - viewport.y) / viewport.zoom;

      const newNode: Node<TrainNodeData> = {
        id: nextNodeId(),
        type: "trainBlock",
        position: {
          x: centerX + Math.random() * 80 - 40,
          y: centerY + Math.random() * 80 - 40,
        },
        data: {
          blockType: block.type,
          label: block.label,
          category: block.category,
          config: { ...block.defaultConfig },
        },
      };

      pushSnapshot();
      addNode(newNode);
      setShowBlockPicker(false);
    },
    [rf, pushSnapshot, addNode],
  );

  const handleSave = useCallback(() => {
    saveVersion();
    markSaved();
    toast.success("Training architecture saved");
    onSaveCallback?.();
  }, [saveVersion, markSaved, onSaveCallback]);

  const handleAutoLayout = useCallback(() => {
    pushSnapshot();
    const currentNodes = useTrainCanvasStore.getState().nodes;
    if (currentNodes.length === 0) return;
    const sorted = [...currentNodes].sort((a, b) => a.position.y - b.position.y);
    const startX = 200;
    const startY = 80;
    const gapY = 140;
    const updated = sorted.map((n, i) => ({
      ...n,
      position: { x: startX, y: startY + i * gapY },
    }));
    setNodes(updated);
    toast.info("Auto layout applied");
  }, [pushSnapshot, setNodes]);

  return (
    <div className="relative flex min-h-0 flex-1 h-full w-full bg-[var(--surface-container-high)]">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={handleNodesChange}
        onEdgesChange={handleEdgesChange}
        onConnect={handleConnect}
        nodeTypes={trainCanvasNodeTypes}
        edgeTypes={trainCanvasEdgeTypes}
        defaultEdgeOptions={{ type: "trainEdge" }}
        fitView
        proOptions={{ hideAttribution: true }}
        colorMode={resolvedTheme}
        snapToGrid
        snapGrid={[16, 16]}
        nodesDraggable
        nodesConnectable
        elementsSelectable
        deleteKeyCode={["Backspace", "Delete"]}
      >
        <Background color="var(--border)" gap={16} />

        <Panel position="top-left" className="left-4! top-4! m-0!">
          <div className="pointer-events-auto">
            <button
              type="button"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-none ring-1 ring-border transition-colors hover:bg-[var(--primary-interactive-hover)]"
              onClick={() => setShowBlockPicker((v) => !v)}
              aria-label="Add training block"
            >
              <i className="far fa-plus" aria-hidden />
            </button>
          </div>
        </Panel>

        {!hideToolbar ? (
          <TrainCanvasToolbar
            pipelineName={pipelineName}
            dirty={!pipelineSaved}
            onSave={handleSave}
            onAutoLayout={handleAutoLayout}
            canUndo={canUndo}
            canRedo={canRedo}
            onUndo={handleUndo}
            onRedo={handleRedo}
          />
        ) : null}
      </ReactFlow>

      {showBlockPicker ? (
        <TrainAddBlockPicker
          onSelect={(type) => handlePickBlock(type)}
          onClose={() => setShowBlockPicker(false)}
          className="absolute bottom-4 left-4 top-[84px] z-50"
        />
      ) : null}
    </div>
  );
}
