<<<<<<< Updated upstream
import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";

import type { RFNodeData } from "@/types/workflow";

export function WorkflowNode({ data }: NodeProps<Node<RFNodeData>>) {
  return (
    <div className="group relative min-w-[200px] rounded-lg border bg-white shadow-sm transition-all duration-300 hover:shadow-md border-gray-200">
      <div className="flex items-start justify-between border-b border-gray-100 p-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-md bg-gray-100">
            <i className="far fa-cube text-lg text-gray-600" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium text-gray-800">
              {data.label}
            </div>
            <div className="text-[10px] text-gray-500 truncate">
              {data.blockType}
            </div>
          </div>
        </div>
        <div className="cursor-help relative flex h-5 w-5 items-center justify-center rounded-full transition duration-200 text-gray-400 hover:text-gray-500 hover:bg-gray-100">
          <i className="far fa-question-circle text-xs" />
        </div>
      </div>
      <Handle
        type="target"
        position={Position.Top}
        className="!h-5 !w-5 !border-1 !border-gray-400 !bg-white"
      />
      <Handle
        type="source"
        position={Position.Bottom}
        className="!h-5 !w-5 !border-1 !border-gray-400 !bg-white"
      />
=======
import { Handle, Position, type NodeProps } from "@xyflow/react";
import type { RFNodeData } from "@/types/workflow";

export function WorkflowNode({ data, selected }: NodeProps) {
  const d = data as RFNodeData;
  return (
    <div
      className={`min-w-[140px] rounded-[var(--radius-md)] border px-3 py-2 shadow-sm ${
        selected
          ? "border-[var(--color-brand)] bg-[var(--color-brand-muted)]"
          : "border-[var(--color-border)] bg-white"
      }`}
    >
      <Handle type="target" position={Position.Left} className="!bg-[var(--color-brand)]" />
      <div className="text-xs font-semibold text-[var(--color-brand)]">{d.type.split("/").pop()}</div>
      <div className="text-sm font-medium text-[var(--color-text)]">{d.label}</div>
      <Handle type="source" position={Position.Right} className="!bg-[var(--color-brand)]" />
>>>>>>> Stashed changes
    </div>
  );
}
