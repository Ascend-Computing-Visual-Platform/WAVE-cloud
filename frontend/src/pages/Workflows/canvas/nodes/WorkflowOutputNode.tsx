import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { toast } from "sonner";

import { getWorkflowSnapshot, useWorkflowStore } from "@/stores/workflowStore";
import { Button } from "@/components/ui/button";
import type { RFNodeData } from "@/types/workflow";
import {
  WORKFLOW_NODE_HANDLE_CLASS,
  WORKFLOW_NODE_HEADER,
  WORKFLOW_NODE_HELP_BTN,
  WORKFLOW_NODE_ICON_BOX,
} from "../workflowNodeChrome";

export function WorkflowOutputNode({ data }: NodeProps<Node<RFNodeData>>) {
  const setWorkflow = useWorkflowStore((s) => s.setWorkflow);

  const handleAddOutput = () => {
    const wf = getWorkflowSnapshot();
    const name = `output_${wf.outputs.length + 1}`;
    setWorkflow({
      ...wf,
      outputs: [...wf.outputs, { type: "JsonField", name }],
    });
    toast.success(`??????${name}?`);
  };

  return (
    <div className="workflow-output-node workflow-surface-interactive group relative w-[280px] border-2">
      <div className={WORKFLOW_NODE_HEADER}>
        <div className="flex items-center gap-3">
          <div className={WORKFLOW_NODE_ICON_BOX}>
            <i className="far fa-upload text-lg text-muted-foreground" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium text-foreground">
              {data.label || "Outputs"}
            </div>
            <div className="text-[10px] text-muted-foreground">
              Results your workflow returns
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <div className={WORKFLOW_NODE_HELP_BTN}>
            <i className="far fa-question-circle text-xs" />
          </div>
        </div>
      </div>

      <div className="p-3">
        <div className="space-y-2">
          <div className="space-y-3">
            <div className="rounded-lg border border-dashed border-border bg-muted/50 p-4 text-center">
              <i className="far fa-link-slash mb-2 text-lg text-muted-foreground" />
              <div className="mb-1 text-xs font-medium text-foreground">
                No Connected Blocks
              </div>
              <div className="text-[11px] text-muted-foreground">
                Connect workflow blocks to this output block to define what your
                workflow returns.
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              className="nodrag h-[38px] min-h-[38px] w-full"
              onClick={handleAddOutput}
            >
              <i className="far fa-plus mr-1" />
              Add Output
            </Button>
          </div>
        </div>
      </div>

      <Handle
        type="target"
        position={Position.Top}
        className={WORKFLOW_NODE_HANDLE_CLASS}
      />
    </div>
  );
}
