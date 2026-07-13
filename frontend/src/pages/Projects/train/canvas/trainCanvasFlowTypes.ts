import type { EdgeTypes, NodeTypes } from "@xyflow/react";
import { TrainBlockNode } from "./nodes/TrainBlockNode";
import { TrainEdge } from "./edges/TrainEdge";

export const trainCanvasNodeTypes: NodeTypes = {
  trainBlock: TrainBlockNode,
};

export const trainCanvasEdgeTypes: EdgeTypes = {
  trainEdge: TrainEdge,
};
