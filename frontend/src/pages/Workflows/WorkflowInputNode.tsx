import { useState } from "react";
import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { toast } from "sonner";

import { getWorkflowSnapshot, useWorkflowStore } from "@/stores/workflowStore";
import type { RFNodeData } from "@/types/workflow";

export function WorkflowInputNode({ data }: NodeProps<Node<RFNodeData>>) {
  const setWorkflow = useWorkflowStore((s) => s.setWorkflow);
  const [editing, setEditing] = useState(false);
  const [inputName, setInputName] = useState("image");

  const handleEdit = () => {
    setEditing(true);
  };

  const handleEditConfirm = () => {
    if (!inputName.trim()) {
      toast.error("输入名称不能为空");
      return;
    }
    const wf = getWorkflowSnapshot();
    if (!wf.inputs.length) {
      toast.error("无可编辑的输入");
      return;
    }
    const next = {
      ...wf,
      inputs: wf.inputs.map((inp, i) =>
        i === 0 ? { ...inp, name: inputName.trim() } : inp,
      ),
    };
    setWorkflow(next);
    setEditing(false);
    toast.success(`输入已重命名为 "${inputName.trim()}"`);
  };

  const handleRemove = () => {
    const wf = getWorkflowSnapshot();
    if (wf.inputs.length <= 1) {
      toast.info("至少保留一个输入");
      return;
    }
    setWorkflow({ ...wf, inputs: wf.inputs.slice(0, -1) });
    toast.success("已删除最后一个自定义输入");
  };

  const handleAddInput = () => {
    const wf = getWorkflowSnapshot();
    const name = `input_${wf.inputs.length + 1}`;
    setWorkflow({
      ...wf,
      inputs: [...wf.inputs, { type: "WorkflowImage", name }],
    });
    toast.success(`已添加输入「${name}」`);
  };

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
              {editing ? (
                <input
                  className="nodrag w-20 bg-transparent text-xs outline-none"
                  value={inputName}
                  onChange={(e) => setInputName(e.target.value)}
                  onBlur={handleEditConfirm}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleEditConfirm();
                    if (e.key === "Escape") setEditing(false);
                  }}
                  autoFocus
                />
              ) : (
                <span>{inputName}</span>
              )}
              <div data-drag-hide="true" className="ml-0.5 flex items-center">
                <button
                  type="button"
                  className="flex h-4 w-4 items-center justify-center rounded text-gray-400 hover:bg-gray-100 hover:text-gray-600"
                  onClick={handleEdit}
                >
                  <i className="far fa-edit text-[10px]" />
                </button>
                <button
                  type="button"
                  className="flex h-4 w-4 items-center justify-center rounded text-gray-400 hover:bg-gray-100 hover:text-gray-600"
                  onClick={handleRemove}
                >
                  <i className="far fa-times text-[10px]" />
                </button>
              </div>
            </div>
          </div>
          <button
            type="button"
            className="nodrag h-[32px] min-h-[32px] w-full rounded-lg border border-gray-300 bg-white px-2.5 text-xs font-medium text-gray-700 transition-colors hover:border-gray-400 hover:bg-gray-50"
            onClick={handleAddInput}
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
