import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";

interface PreviewLabelListProps {
  labels: Array<{ name: string; color: string; bg: string; hotkey: string; selected: boolean }>;
  modeTool: "move" | "pan" | "polygon";
  visibleLabelNames: Set<string>;
  drawLabelName: string | null;
  xmlParseFailed: boolean;
  onToggleLabelVisibility: (idx: number) => void;
  onSelectDrawLabel: (idx: number) => void;
  onDeleteLabel?: (labelValue: string) => void;
  onAddLabel?: () => void;
}

export function PreviewLabelList({
  labels,
  modeTool,
  visibleLabelNames,
  drawLabelName,
  xmlParseFailed,
  onToggleLabelVisibility,
  onSelectDrawLabel,
  onDeleteLabel,
  onAddLabel,
}: PreviewLabelListProps) {
  const { t } = useTranslation("projects");

  return (
    <div className="tpl-preview-labels" role="list">
      {labels.map((label, i) => {
        const isPolygonMode = modeTool === "polygon";
        const isVisible = visibleLabelNames.has(label.name);
        const isDrawTarget = drawLabelName === label.name;
        const isActive = isPolygonMode ? isDrawTarget : isVisible;
        return (
          <div
            key={label.name}
            role="listitem"
            className={cn(
              "tpl-preview-label-wrap",
              isActive && "tpl-preview-label-wrap--selected",
              isDrawTarget && isActive && "tpl-preview-label-wrap--draw",
            )}
            style={
              {
                "--color": label.color,
              } as React.CSSProperties
            }
          >
            <button
              type="button"
              aria-pressed={isActive}
              title={
                isPolygonMode
                  ? isDrawTarget
                    ? t("preview.labelDrawActive")
                    : t("preview.labelDrawSelect")
                  : isVisible
                    ? t("preview.labelHide")
                    : t("preview.labelShow")
              }
              className="tpl-preview-label"
              style={{ color: label.color }}
              onClick={() => (isPolygonMode ? onSelectDrawLabel(i) : onToggleLabelVisibility(i))}
            >
              {label.name}
              {label.hotkey ? (
                <span className="tpl-preview-label__hotkey" aria-hidden>
                  {label.hotkey}
                </span>
              ) : null}
            </button>
            {onDeleteLabel ? (
              <button
                type="button"
                className="tpl-preview-label__remove"
                aria-label={t("preview.deleteLabel", { name: label.name })}
                onClick={() => onDeleteLabel(label.name)}
              >
                <i className="far fa-xmark text-[9px]" aria-hidden />
              </button>
            ) : null}
          </div>
        );
      })}
      {onAddLabel ? (
        <button
          type="button"
          className="tpl-preview-label-add"
          aria-label={t("preview.addLabel")}
          disabled={xmlParseFailed}
          title={xmlParseFailed ? t("preview.fixXmlFirst") : undefined}
          onClick={onAddLabel}
        >
          <i className="far fa-plus text-[10px]" aria-hidden />
          <span>{t("preview.addLabel")}</span>
        </button>
      ) : null}
    </div>
  );
}
