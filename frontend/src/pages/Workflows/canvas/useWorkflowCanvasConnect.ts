import { useCallback, type MutableRefObject } from "react";
import {
  addEdge,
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
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { useWorkflowStore } from "@/stores/workflowStore";
import type { RFNodeData } from "@/types/workflow";
import type { BuilderAssistMode } from "./builderAssist";
import {
  GHOST_EDGE_ID,
  GHOST_NODE_ID,
  createGhostNode,
  createPendingEdge,
  ghostAnchorPosition,
  isGhostConnection,
  isValidWorkflowCanvasConnection,
  stripGhostFromFlow,
  type PendingConnectionSource,
} from "./workflowCanvasConnection";
import { commitFlowWithEdgeBinding } from "./workflowPortBinding";

type CommitFlow = (nodes: Node<RFNodeData>[], edges: Edge[]) => void;

export function useWorkflowCanvasConnect({
  nodes,
  edges,
  assistMode,
  commitFlow,
  applyAssistEdges,
  suppressPaneClickRef,
  dismissGhost,
}: {
  nodes: Node<RFNodeData>[];
  edges: Edge[];
  assistMode: BuilderAssistMode;
  commitFlow: CommitFlow;
  applyAssistEdges: (
    nextNodes: Node<RFNodeData>[],
    nextEdges: Edge[],
    mode: BuilderAssistMode,
  ) => Edge[];
  suppressPaneClickRef: MutableRefObject<boolean>;
  dismissGhost: () => void;
}) {
  const { t } = useTranslation("workflows");
  const { screenToFlowPosition } = useReactFlow();

  const placeGhost = useCallback(
    (flowPoint: XYPosition, source: PendingConnectionSource) => {
      const { nodes: n, edges: e } = useWorkflowStore.getState();
      const stripped = stripGhostFromFlow(n, e);
      commitFlow(
        [...stripped.nodes, createGhostNode(ghostAnchorPosition(flowPoint), source)],
        [...stripped.edges, createPendingEdge(source)],
      );
    },
    [commitFlow],
  );

  const onConnectStart = useCallback(() => {
    const { nodes: n, edges: e } = useWorkflowStore.getState();
    const stripped = stripGhostFromFlow(n, e);
    if (stripped.nodes.length !== n.length || stripped.edges.length !== e.length) {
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
    [placeGhost, screenToFlowPosition, suppressPaneClickRef],
  );

  const finalizeStepConnection = useCallback(
    (
      nextNodes: Node<RFNodeData>[],
      nextEdges: Edge[],
      source: string | null | undefined,
      target: string | null | undefined,
    ) => {
      if (!source || !target) {
        commitFlow(nextNodes, nextEdges);
        return;
      }
      const result = commitFlowWithEdgeBinding(nextNodes, nextEdges, {
        source,
        target,
      });
      commitFlow(result.nodes, result.edges);
      if (result.boundCount > 0) {
        toast.success(t("bindSuccess", { count: result.boundCount }));
      }
      if (result.validationErrors.length > 0) {
        toast.error(result.validationErrors.join("；"));
      }
    },
    [commitFlow, t],
  );

  const onConnect: OnConnect = useCallback(
    (conn: Connection) => {
      if (isGhostConnection(conn)) return;
      const stripped = stripGhostFromFlow(nodes, edges);
      const rawEdges = addEdge(conn, stripped.edges);

      if (assistMode === "manual") {
        // Manual: no automatic field wiring, just add the edge
        commitFlow(stripped.nodes, rawEdges);
        return;
      }

      if (assistMode === "quick") {
        // Quick: auto-wire fields and notify what was bound
        const result = commitFlowWithEdgeBinding(stripped.nodes, rawEdges, {
          source: conn.source,
          target: conn.target,
        });
        commitFlow(result.nodes, result.edges);
        if (result.boundCount > 0) {
          toast.success(t("bindSuccess", { count: result.boundCount }));
        }
        return;
      }

      // Auto: auto-connect edges + silently wire fields
      const assistedEdges = applyAssistEdges(stripped.nodes, rawEdges, assistMode);
      finalizeStepConnection(stripped.nodes, assistedEdges, conn.source, conn.target);
    },
    [nodes, edges, finalizeStepConnection, assistMode, applyAssistEdges, commitFlow, t],
  );

  const onReconnect = useCallback(
    (oldEdge: Edge, newConnection: Connection) => {
      const stripped = stripGhostFromFlow(nodes, edges);
      const nextEdges = reconnectEdge(oldEdge, newConnection, stripped.edges);
      if (
        oldEdge.id === GHOST_EDGE_ID &&
        newConnection.target &&
        !isGhostConnection(newConnection)
      ) {
        finalizeStepConnection(
          stripped.nodes,
          nextEdges,
          newConnection.source,
          newConnection.target,
        );
        return;
      }
      if (oldEdge.id !== GHOST_EDGE_ID) {
        finalizeStepConnection(
          stripped.nodes,
          nextEdges,
          newConnection.source,
          newConnection.target,
        );
      }
    },
    [nodes, edges, finalizeStepConnection],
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

  const onPaneClick = useCallback(() => {
    if (suppressPaneClickRef.current) return;
    const { nodes: n } = useWorkflowStore.getState();
    if (n.some((node) => node.id === GHOST_NODE_ID)) {
      dismissGhost();
    }
  }, [dismissGhost, suppressPaneClickRef]);

  return {
    onConnectStart,
    onConnectEnd,
    onConnect,
    onReconnect,
    onReconnectEnd,
    isValidConnection,
    onPaneClick,
  };
}
