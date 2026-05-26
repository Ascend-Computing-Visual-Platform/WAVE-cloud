import { useEffect, useRef, useState } from "react";
import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { toast } from "sonner";

import { getWorkflowSnapshot, useWorkflowStore } from "@/stores/workflowStore";
import type { RFNodeData } from "@/types/workflow";
import {
  WORKFLOW_NODE_HANDLE_CLASS,
  WORKFLOW_NODE_HEADER,
  WORKFLOW_NODE_HELP_BTN,
  WORKFLOW_NODE_ICON_BOX,
} from "../workflowNodeChrome";

export function WorkflowInputNode({ data }: NodeProps<Node<RFNodeData>>) {
  const setWorkflow = useWorkflowStore((s) => s.setWorkflow);
  const [editing, setEditing] = useState(false);
  const [inputName, setInputName] = useState("image");
  const editInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing) {
      editInputRef.current?.focus();
    }
  }, [editing]);

  const handleEdit = () => {
    setEditing(true);
  };

  const handleEditConfirm = () => {
    if (!inputName.trim()) {
      toast.error("????????");
      return;
    }
    const wf = getWorkflowSnapshot();
    if (!wf.inputs.length) {
      toast.error("???????");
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
    toast.success(`??????? "${inputName.trim()}"`);
  };

  const handleRemove = () => {
    const wf = getWorkflowSnapshot();
    if (wf.inputs.length <= 1) {
      toast.info("????????");
      return;
    }
    setWorkflow({ ...wf, inputs: wf.inputs.slice(0, -1) });
    toast.success("????????????");
  };

  const handleAddInput = () => {
    const wf = getWorkflowSnapshot();
    const name = `input_${wf.inputs.length + 1}`;
    setWorkflow({
      ...wf,
      inputs: [...wf.inputs, { type: "WorkflowImage", name }],
    });
    toast.success(`??????${name}?`);
  };

  return (
    <div className="workflow-input-node workflow-surface-interactive group relative min-w-[280px]">
      <div className={WORKFLOW_NODE_HEADER}>
        <div className="flex items-center gap-3">
          <div className={WORKFLOW_NODE_ICON_BOX}>
            <i className="far fa-download text-lg text-muted-foreground" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium text-foreground">
              {data.label || "Inputs"}
            </div>
            <div className="text-[10px] text-muted-foreground">
              Data your workflow needs to run
            </div>
          </div>
        </div>
        <div className={WORKFLOW_NODE_HELP_BTN}>
          <i className="far fa-question-circle text-xs" />
        </div>
      </div>

      <div className="p-3">
        <div className="space-y-3">
          <div className="nodrag group/item transition-transform duration-200">
            <div className="inline-flex cursor-grab items-center gap-1.5 rounded-md border border-border bg-muted px-2 py-1 text-xs font-medium text-foreground active:cursor-grabbing">
              <i className="far fa-image" />
              {editing ? (
                <input
                  ref={editInputRef}
                  className="nodrag w-20 bg-transparent text-xs outline-none"
                  value={inputName}
                  onChange={(e) => setInputName(e.target.value)}
                  onBlur={handleEditConfirm}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleEditConfirm();
                    if (e.key === "Escape") setEditing(false);
                  }}
                />
              ) : (
                <span>{inputName}</span>
              )}
              <div data-drag-hide="true" className="ml-0.5 flex items-center">
                <button
                  type="button"
                  className="flex h-4 w-4 items-center justify-center rounded text-muted-foreground hover:bg-[var(--state-hover)] hover:text-foreground"
                  onClick={handleEdit}
                >
                  <i className="far fa-edit text-[10px]" />
                </button>
                <button
                  type="button"
                  className="flex h-4 w-4 items-center justify-center rounded text-muted-foreground hover:bg-[var(--state-hover)] hover:text-foreground"
                  onClick={handleRemove}
                >
                  <i className="far fa-times text-[10px]" />
                </button>
              </div>
            </div>
          </div>
          <button
            type="button"
            className="nodrag h-[32px] min-h-[32px] w-full rounded-lg border border-border bg-card px-2.5 text-xs font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-[var(--state-hover)]"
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
        className={WORKFLOW_NODE_HANDLE_CLASS}
      />
    </div>
  );
}
