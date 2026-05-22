import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { toast } from "sonner";

import { getWorkflowSnapshot, useWorkflowStore } from "@/stores/workflowStore";
import type { RFNodeData } from "@/types/workflow";

export function WorkflowOutputNode({ data }: NodeProps<Node<RFNodeData>>) {
  const setWorkflow = useWorkflowStore((s) => s.setWorkflow);

  const handleAddOutput = () => {
    const wf = getWorkflowSnapshot();
    const name = `output_${wf.outputs.length + 1}`;
    setWorkflow({
      ...wf,
      outputs: [...wf.outputs, { type: "JsonField", name }],
    });
    toast.success(`已添加输出「${name}」`);
  };

  return (
    <div className="workflow-output-node group relative w-[280px] rounded-lg border-2 bg-white shadow-sm hover:shadow-md border-gray-200">
      <div className="flex items-start justify-between border-b border-gray-100 p-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-md bg-gray-100">
            <i className="text-lg text-gray-600 far fa-upload" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium text-gray-800">
              {data.label || "Outputs"}
            </div>
            <div className="text-[10px] text-gray-600">
              Results your workflow returns
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <div className="cursor-help relative flex h-5 w-5 items-center justify-center rounded-full transition duration-200 text-gray-400 hover:text-gray-500 hover:bg-gray-100">
            <i className="far fa-question-circle text-xs" />
          </div>
        </div>
      </div>

      <div className="p-3">
        <div className="space-y-2">
          <div className="space-y-3">
            <div className="rounded-lg border border-dashed border-gray-200 bg-gray-50 p-4 text-center">
              <i className="far fa-link-slash mb-2 text-lg text-gray-400" />
              <div className="mb-1 text-xs font-medium text-gray-700">
                No Connected Blocks
              </div>
              <div className="text-[11px] text-gray-500">
                Connect workflow blocks to this output block to define what your
                workflow returns.
              </div>
            </div>
            <button
              type="button"
              className="nodrag h-[38px] min-h-[38px] w-full rounded-lg border border-gray-300 bg-white px-3 text-sm font-medium text-gray-700 transition-colors hover:border-gray-400 hover:bg-gray-50"
              onClick={handleAddOutput}
            >
              <i className="far fa-plus mr-1" />
              Add Output
            </button>
          </div>
        </div>
      </div>

      <Handle
        type="target"
        position={Position.Top}
        className="!h-5 !w-5 !border-1 !border-gray-400 !bg-white"
      />
    </div>
  );
}
