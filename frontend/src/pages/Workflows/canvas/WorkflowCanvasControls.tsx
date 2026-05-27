import { Panel, useReactFlow } from "@xyflow/react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

export function WorkflowCanvasControls({
  locked,
  onLockedChange,
  showMinimap,
  onShowMinimapChange,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onAutoLayout,
}: {
  locked: boolean;
  onLockedChange: (v: boolean) => void;
  showMinimap: boolean;
  onShowMinimapChange: (v: boolean) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onAutoLayout: () => void;
}) {
  const { zoomIn, zoomOut, fitView } = useReactFlow();

  const handleLockToggle = () => {
    const next = !locked;
    onLockedChange(next);
    toast.info(next ? "画布已锁定" : "画布已解锁");
  };

  return (
    <Panel position="bottom-center" className="mb-4!">
      <div className="workflow-toolbar">
        <button
          type="button"
          className="workflow-icon-btn"
          aria-label="撤销"
          disabled={!canUndo}
          onClick={onUndo}
        >
          <i className="far fa-undo text-sm" aria-hidden />
        </button>
        <button
          type="button"
          className="workflow-icon-btn"
          aria-label="重做"
          disabled={!canRedo}
          onClick={onRedo}
        >
          <i className="far fa-redo text-sm" aria-hidden />
        </button>
        <div className="workflow-toolbar-divider" />
        <button
          type="button"
          className="workflow-icon-btn"
          aria-label="自动布局连线"
          onClick={onAutoLayout}
        >
          <i className="far fa-sitemap text-sm" aria-hidden />
        </button>
        <div className="workflow-toolbar-divider" />
        <button
          type="button"
          className="workflow-icon-btn"
          aria-label="缩小"
          onClick={() => void zoomOut()}
        >
          <i className="far fa-minus text-sm" aria-hidden />
        </button>
        <button
          type="button"
          className="workflow-icon-btn"
          aria-label="放大"
          onClick={() => void zoomIn()}
        >
          <i className="far fa-plus text-sm" aria-hidden />
        </button>
        <div className="workflow-toolbar-divider" />
        <button
          type="button"
          className={cn(
            "workflow-icon-btn",
            locked && "bg-secondary text-secondary-foreground",
          )}
          aria-label={locked ? "解锁画布" : "锁定画布"}
          onClick={handleLockToggle}
        >
          <i
            className={cn("far text-sm", locked ? "fa-lock" : "fa-lock-open")}
            aria-hidden
          />
        </button>
        <div className="workflow-toolbar-divider" />
        <button
          type="button"
          className="workflow-icon-btn"
          aria-label="适应视图"
          onClick={() => void fitView()}
        >
          <i className="far fa-expand text-sm" aria-hidden />
        </button>
        <button
          type="button"
          className={cn(
            "workflow-icon-btn",
            showMinimap && "bg-secondary text-secondary-foreground",
          )}
          aria-label={showMinimap ? "隐藏小地图" : "显示小地图"}
          onClick={() => onShowMinimapChange(!showMinimap)}
        >
          <i className="far fa-map text-sm" aria-hidden />
        </button>
      </div>
    </Panel>
  );
}
