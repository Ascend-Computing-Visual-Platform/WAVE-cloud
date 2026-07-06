import { Panel, useReactFlow } from "@xyflow/react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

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
  const { t } = useTranslation("workflows");
  const { zoomIn, zoomOut, fitView } = useReactFlow();

  const handleLockToggle = () => {
    const next = !locked;
    onLockedChange(next);
    toast.info(next ? t("toast.canvasLocked") : t("toast.canvasUnlocked"));
  };

  return (
    <Panel position="bottom-center" className="mb-4!">
      <div className="workflow-toolbar">
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          className="rounded-md"
          aria-label={t("canvas.undo")}
          disabled={!canUndo}
          onClick={onUndo}
        >
          <i className="far fa-undo text-sm" aria-hidden />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          className="rounded-md"
          aria-label={t("canvas.redo")}
          disabled={!canRedo}
          onClick={onRedo}
        >
          <i className="far fa-redo text-sm" aria-hidden />
        </Button>
        <div className="workflow-toolbar-divider" />
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          className="rounded-md"
          aria-label={t("canvas.autoLayout")}
          onClick={onAutoLayout}
        >
          <i className="far fa-sitemap text-sm" aria-hidden />
        </Button>
        <div className="workflow-toolbar-divider" />
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          className="rounded-md"
          aria-label={t("canvas.zoomOut")}
          onClick={() => void zoomOut()}
        >
          <i className="far fa-minus text-sm" aria-hidden />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          className="rounded-md"
          aria-label={t("canvas.zoomIn")}
          onClick={() => void zoomIn()}
        >
          <i className="far fa-plus text-sm" aria-hidden />
        </Button>
        <div className="workflow-toolbar-divider" />
        <Button
          type="button"
          variant={locked ? "secondary" : "ghost"}
          size="icon-xs"
          className="rounded-md"
          aria-label={locked ? t("canvas.unlockCanvas") : t("canvas.lockCanvas")}
          onClick={handleLockToggle}
        >
          <i
            className={`far text-sm ${locked ? "fa-lock" : "fa-lock-open"}`}
            aria-hidden
          />
        </Button>
        <div className="workflow-toolbar-divider" />
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          className="rounded-md"
          aria-label={t("canvas.fitView")}
          onClick={() => void fitView()}
        >
          <i className="far fa-expand text-sm" aria-hidden />
        </Button>
        <Button
          type="button"
          variant={showMinimap ? "secondary" : "ghost"}
          size="icon-xs"
          className="rounded-md"
          aria-label={showMinimap ? t("canvas.hideMinimap") : t("canvas.showMinimap")}
          onClick={() => onShowMinimapChange(!showMinimap)}
        >
          <i className="far fa-map text-sm" aria-hidden />
        </Button>
      </div>
    </Panel>
  );
}
