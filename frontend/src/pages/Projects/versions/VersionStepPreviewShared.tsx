import { cn } from "@/lib/utils";
import { useState, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { Input } from "@/components/ui/input";
import { parseCommittedParamNumber } from "./versionStepPreviewUtils";

/** 数字参数输入：编辑时保留字符串，失焦/回车后再提交，避免空值被写成 0 */
export function ParamNumberInput({
  value,
  defaultValue,
  min,
  max,
  step,
  onChange,
  className,
}: {
  value: number | undefined;
  defaultValue: number;
  min?: number;
  max?: number;
  step?: number;
  onChange: (value: number) => void;
  className?: string;
}) {
  const resolved = value ?? defaultValue;
  const [draft, setDraft] = useState(() => String(resolved));
  const [lastResolved, setLastResolved] = useState(resolved);

  if (resolved !== lastResolved) {
    setLastResolved(resolved);
    setDraft(String(resolved));
  }

  function commit(raw: string) {
    const next = parseCommittedParamNumber(raw, defaultValue, min, max);
    setDraft(String(next));
    onChange(next);
  }

  return (
    <Input
      type="number"
      value={draft}
      min={min}
      max={max}
      step={step}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => commit(draft)}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          commit(draft);
          e.currentTarget.blur();
        }
      }}
      className={className}
      variant="outlined"
    />
  );
}

export function PreviewCanvasFrame({
  canvasRef,
  caption,
  previewLabel,
  previewSrc,
  borderClassName,
  onPreview,
}: {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  caption: string;
  previewLabel: string;
  previewSrc?: string;
  borderClassName?: string;
  onPreview: (src: string, label: string) => void;
}) {
  const { t } = useTranslation("projects");

  function handleOpenPreview() {
    if (previewSrc) {
      onPreview(previewSrc, previewLabel);
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas || canvas.width === 0 || canvas.height === 0) return;
    try {
      onPreview(canvas.toDataURL("image/png"), previewLabel);
    } catch {
      // 跨域图片可能导致 canvas 污染，无法导出
    }
  }

  return (
    <div className="flex flex-col items-center gap-1.5">
      <button
        type="button"
        className={cn(
          "relative w-full cursor-pointer overflow-hidden rounded-md border bg-muted/30 transition-opacity hover:opacity-90",
          borderClassName,
        )}
        onClick={handleOpenPreview}
        aria-label={t("versionsPage.stepPreview.zoomCaption", { caption })}
      >
        <canvas ref={canvasRef} className="pointer-events-none block h-auto w-full" />
      </button>
      <span className="text-[11px] text-muted-foreground">{caption}</span>
    </div>
  );
}

export function StepOptionCard({
  label,
  icon,
  locked,
  isUsed,
  onClick,
}: {
  label: string;
  icon: string;
  locked: boolean;
  isUsed: boolean;
  onClick: () => void;
}) {
  const { t } = useTranslation("projects");

  return (
    <button
      type="button"
      disabled={locked}
      onClick={onClick}
      className={cn(
        "group relative flex flex-col items-center gap-2 rounded-lg border p-3 text-center transition-all",
        locked
          ? "bg-[var(--surface-container)]/30 opacity-60 cursor-not-allowed"
          : isUsed
            ? "border-primary/30 bg-primary/5 hover:border-primary/50 hover:bg-primary/10 cursor-pointer"
            : "bg-[var(--surface-container)] hover:bg-[var(--state-hover)] cursor-pointer",
      )}
    >
      <div className="relative size-14 overflow-hidden rounded-md bg-muted">
        <div className="flex size-full items-center justify-center text-xl text-muted-foreground">
          <i className={cn("far", icon)} aria-hidden />
        </div>
        {locked && (
          <div className="absolute inset-0 flex items-center justify-center bg-background/60">
            <i className="fas fa-lock text-xs text-muted-foreground" aria-hidden />
          </div>
        )}
        {isUsed && !locked && (
          <div className="absolute inset-0 flex items-center justify-center bg-primary/10">
            <i className="fas fa-check text-xs text-primary" aria-hidden />
          </div>
        )}
      </div>
      <span className="text-xs font-medium leading-tight">{label}</span>
      {locked && (
        <span className="text-[10px] text-muted-foreground">
          {t("versionsPage.stepPreview.upgradeRequired")}
        </span>
      )}
    </button>
  );
}
