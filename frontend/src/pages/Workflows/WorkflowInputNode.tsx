import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";

import type { RFNodeData } from "@/types/workflow";

export function WorkflowInputNode({ data }: NodeProps<Node<RFNodeData>>) {
  return (
    <div className="workflow-input-node group relative min-w-[280px] rounded-lg border bg-white shadow-sm transition-all duration-300 hover:shadow-md border-gray-200">
      <div className="flex items-start justify-between border-b border-gray-100 p-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-md bg-gray-100">
            <i className="text-lg text-gray-600 far fa-download" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium text-gray-800">
              {data.label || "Inputs"}
            </div>
            <div className="text-[10px] text-gray-600">
              Data your workflow needs to run
            </div>
          </div>
        </div>
        <div className="cursor-help relative flex h-5 w-5 items-center justify-center rounded-full transition duration-200 text-gray-400 hover:text-gray-500 hover:bg-gray-100">
          <i className="far fa-question-circle text-xs" />
        </div>
      </div>

      <div className="p-3">
        <div className="space-y-3">
          <div className="nodrag group/item transition-transform duration-200">
            <div className="inline-flex cursor-grab items-center gap-1.5 rounded-md border border-gray-200 bg-gray-50 px-2 py-1 text-xs font-medium text-gray-700 active:cursor-grabbing">
              <i className="far fa-image" />
              <span>image</span>
              <div
                data-drag-hide="true"
                className="ml-0.5 flex items-center"
              >
                <button
                  type="button"
                  className="flex h-4 w-4 items-center justify-center rounded text-gray-400 hover:bg-gray-100 hover:text-gray-600"
                >
                  <i className="far fa-edit text-[10px]" />
                </button>
                <button
                  type="button"
                  className="flex h-4 w-4 items-center justify-center rounded text-gray-400 hover:bg-gray-100 hover:text-gray-600"
                >
                  <i className="far fa-times text-[10px]" />
                </button>
              </div>
            </div>
          </div>
          <button
            type="button"
            className="h-[32px] min-h-[32px] w-full rounded-lg border border-gray-300 bg-white px-2.5 text-xs font-medium text-gray-700 transition-colors hover:border-gray-400 hover:bg-gray-50"
          >
            <i className="far fa-plus mr-1" />
            Add Input
          </button>
        </div>
      </div>

      <Handle
        type="source"
        position={Position.Bottom}
        className="!h-5 !w-5 !border-1 !border-gray-400 !bg-white"
      />
    </div>
  );
}
