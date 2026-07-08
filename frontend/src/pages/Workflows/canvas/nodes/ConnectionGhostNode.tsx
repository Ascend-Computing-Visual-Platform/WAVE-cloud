import { Handle, Position } from "@xyflow/react";
import { AddBlockPicker } from "../AddBlockPicker";
import { useWorkflowCanvasActions } from "../useWorkflowCanvasActions";

function GhostBlockSkeleton() {
  return (
    <div className="ghost-node-drag-handle w-[280px] cursor-grab overflow-hidden rounded-lg bg-[var(--surface-container)] shadow-none active:cursor-grabbing">
      <div className="border-b border-[var(--divider)] p-3">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-muted">
            <i className="far fa-plus text-lg text-muted-foreground" aria-hidden />
          </div>
          <div className="min-w-0 flex-1">
            <div className="mb-1 h-3 w-16 rounded bg-muted" />
            <div className="h-4 w-24 rounded bg-border" />
          </div>
        </div>
      </div>
    </div>
  );
}

export function ConnectionGhostNode() {
  const { addBlockFromPicker, dismissGhost } = useWorkflowCanvasActions();

  return (
    <div className="pointer-events-auto relative flex items-start">
      <Handle
        type="target"
        position={Position.Top}
        className="!h-3 !w-3 !border-0 !bg-transparent opacity-0"
        isConnectable={false}
      />
      <Handle
        type="source"
        position={Position.Bottom}
        className="!h-3 !w-3 !border-0 !bg-transparent opacity-0"
        isConnectable={false}
      />
      <GhostBlockSkeleton />
      <AddBlockPicker
        onSelect={(block) => addBlockFromPicker(block)}
        onClose={dismissGhost}
        className="nodrag nowheel nopan pointer-events-auto absolute top-1/2 left-full z-50 ml-4 -translate-y-1/2"
      />
    </div>
  );
}
