import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { type ModeTool } from "./previewAnnotationUtils";
import { IconMove, IconPan, IconPolygon, IconZoomIn, IconZoomOut, IconZoomPresets } from "./PreviewIcons";

export function PreviewToolbar({
  modeTool,
  onModeToolChange,
  onZoomIn,
  onZoomOut,
  zoomPresetsOpen,
  onToggleZoomPresets,
  onZoomFit,
  onZoomActual,
}: {
  modeTool: ModeTool;
  onModeToolChange: (tool: ModeTool) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  zoomPresetsOpen: boolean;
  onToggleZoomPresets: () => void;
  onZoomFit: () => void;
  onZoomActual: () => void;
}) {
  const { t } = useTranslation("projects");
  const presetsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!zoomPresetsOpen) return;
    function handleClickOutside(e: MouseEvent) {
      if (presetsRef.current && !presetsRef.current.contains(e.target as Node)) {
        onToggleZoomPresets();
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [zoomPresetsOpen, onToggleZoomPresets]);

  const modeTools: { id: ModeTool; icon: React.ReactNode; labelKey: string }[] = [
    { id: "move", icon: <IconMove />, labelKey: "preview.toolMove" },
    { id: "polygon", icon: <IconPolygon />, labelKey: "preview.toolPolygon" },
    { id: "pan", icon: <IconPan />, labelKey: "preview.toolPan" },
  ];

  return (
    <div className="tpl-preview-toolbar tpl-preview-toolbar--left" role="toolbar" aria-label={t("preview.toolbarLabel")}>
      <div className="tpl-preview-toolbar__group" aria-hidden />
      <div className="tpl-preview-toolbar__group">
        {modeTools.map((tool) => (
          <button
            key={tool.id}
            type="button"
            className={cn("tpl-preview-tool", modeTool === tool.id && "tpl-preview-tool--active")}
            aria-label={t(tool.labelKey)}
            tabIndex={-1}
            onClick={() => onModeToolChange(tool.id)}
          >
            {tool.icon}
          </button>
        ))}

        <div className="tpl-preview-toolbar__divider" aria-hidden />

        <button
          type="button"
          className="tpl-preview-tool"
          aria-label={t("preview.zoomIn")}
          tabIndex={-1}
          onClick={onZoomIn}
        >
          <IconZoomIn />
        </button>

        <div ref={presetsRef} className="tpl-preview-tool-wrap">
          <button
            type="button"
            className={cn("tpl-preview-tool", zoomPresetsOpen && "tpl-preview-tool--active")}
            aria-label={t("preview.zoomPresets")}
            aria-expanded={zoomPresetsOpen}
            tabIndex={-1}
            onClick={onToggleZoomPresets}
          >
            <IconZoomPresets />
          </button>
          {zoomPresetsOpen && (
            <div className="tpl-preview-zoom-flyout" role="menu">
              <button type="button" className="tpl-preview-zoom-flyout__item" role="menuitem" onClick={onZoomFit}>
                <span>{t("preview.zoomFit")}</span>
                <span className="tpl-preview-zoom-flyout__shortcut">
                  <kbd>shift</kbd>
                  <kbd>1</kbd>
                </span>
              </button>
              <button type="button" className="tpl-preview-zoom-flyout__item" role="menuitem" onClick={onZoomActual}>
                <span>{t("preview.zoomActual")}</span>
                <span className="tpl-preview-zoom-flyout__shortcut">
                  <kbd>shift</kbd>
                  <kbd>2</kbd>
                </span>
              </button>
            </div>
          )}
        </div>

        <button
          type="button"
          className="tpl-preview-tool"
          aria-label={t("preview.zoomOut")}
          tabIndex={-1}
          onClick={onZoomOut}
        >
          <IconZoomOut />
        </button>
      </div>
    </div>
  );
}
