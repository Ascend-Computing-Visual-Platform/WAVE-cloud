import { Panel, useReactFlow, useViewport } from "@xyflow/react";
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
  const { zoomIn, zoomOut, zoomTo, fitView } = useReactFlow();
  const { zoom } = useViewport();

  const handleLockToggle = () => {
    const next = !locked;
    onLockedChange(next);
    toast.info(next ? t("toast.canvasLocked") : t("toast.canvasUnlocked"));
  };

  const handleFitView = () =>
    fitView({
      padding: 0.18,
      minZoom: 0.2,
      maxZoom: 1.1,
      duration: 280,
    });

  return (
    <Panel position="bottom-center" className="mb-4!">
      <div className="workflow-toolbar">
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          className="rounded-md"
          aria-label={t("canvas.undo")}
          title={t("canvas.undo")}
          disabled={locked || !canUndo}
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
          title={t("canvas.redo")}
          disabled={locked || !canRedo}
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
          title={t("canvas.autoLayout")}
          disabled={locked}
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
          title={t("canvas.zoomOut")}
          onClick={() => void zoomOut({ duration: 180 })}
        >
          <i className="far fa-minus text-sm" aria-hidden />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          className="rounded-md"
          aria-label={t("canvas.zoomIn")}
          title={t("canvas.zoomIn")}
          onClick={() => void zoomIn({ duration: 180 })}
        >
          <i className="far fa-plus text-sm" aria-hidden />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          className="h-8 min-w-12 rounded-md px-2 text-[11px] tabular-nums"
          aria-label={t("canvas.resetZoom")}
          title={t("canvas.resetZoom")}
          onClick={() => void zoomTo(1, { duration: 220 })}
        >
          {Math.round(zoom * 100)}%
        </Button>
        <div className="workflow-toolbar-divider" />
        <Button
          type="button"
          variant={locked ? "secondary" : "ghost"}
          size="icon-xs"
          className="rounded-md"
          aria-label={locked ? t("canvas.unlockCanvas") : t("canvas.lockCanvas")}
          title={locked ? t("canvas.unlockCanvas") : t("canvas.lockCanvas")}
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
          title={t("canvas.fitView")}
          onClick={() => void handleFitView()}
        >
          <i className="far fa-expand text-sm" aria-hidden />
        </Button>
        <Button
          type="button"
          variant={showMinimap ? "secondary" : "ghost"}
          size="icon-xs"
          className="rounded-md"
          aria-label={showMinimap ? t("canvas.hideMinimap") : t("canvas.showMinimap")}
          title={showMinimap ? t("canvas.hideMinimap") : t("canvas.showMinimap")}
          onClick={() => onShowMinimapChange(!showMinimap)}
        >
          <i className="far fa-map text-sm" aria-hidden />
        </Button>
      </div>
    </Panel>
  );
}
