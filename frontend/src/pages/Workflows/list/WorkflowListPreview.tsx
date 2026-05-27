import { useEffect, useMemo } from "react";
import { Background, ReactFlow, ReactFlowProvider, useReactFlow } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { specToListPreviewFlow } from "@/lib/workflowListPreview";
import type { WorkflowSpec } from "@/types/workspace";
import {
  PreviewGetStartedNode,
  PreviewInputNode,
  PreviewOutputNode,
  PreviewStepNode,
} from "./WorkflowListPreviewNodes";

const previewNodeTypes = {
  previewInput: PreviewInputNode,
  previewOutput: PreviewOutputNode,
  previewGetStarted: PreviewGetStartedNode,
  previewStep: PreviewStepNode,
};

function FitPreviewView({ specKey }: { specKey: string }) {
  const { fitView } = useReactFlow();
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      void fitView({ padding: 0.12, maxZoom: 1, minZoom: 0.05, duration: 0 });
    });
    return () => cancelAnimationFrame(id);
  }, [fitView, specKey]);
  return null;
}

function WorkflowListPreviewInner({ spec }: { spec: WorkflowSpec }) {
  const { nodes, edges } = useMemo(() => specToListPreviewFlow(spec), [spec]);
  const specKey = useMemo(
    () =>
      JSON.stringify({
        steps: spec.steps?.map((s) => s.name),
        inputs: spec.inputs?.length,
        outputs: spec.outputs?.length,
      }),
    [spec],
  );

  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      nodeTypes={previewNodeTypes}
      nodesDraggable={false}
      nodesConnectable={false}
      elementsSelectable={false}
      panOnDrag={false}
      zoomOnScroll={false}
      zoomOnPinch={false}
      zoomOnDoubleClick={false}
      preventScrolling={false}
      proOptions={{ hideAttribution: true }}
      className="pointer-events-none"
      defaultEdgeOptions={{
        type: "smoothstep",
        style: { stroke: "rgb(177, 177, 183)", strokeWidth: 1 },
      }}
    >
      <Background gap={12} size={1} color="#ebebeb" />
      <FitPreviewView specKey={specKey} />
    </ReactFlow>
  );
}

export function WorkflowListPreview({ spec }: { spec: WorkflowSpec }) {
  return (
    <div className="pointer-events-none relative h-40 w-full overflow-hidden rounded-t-xl bg-muted/40">
      <div className="h-full w-full">
        <ReactFlowProvider>
          <WorkflowListPreviewInner spec={spec} />
        </ReactFlowProvider>
      </div>
    </div>
  );
}
