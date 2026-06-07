import { useState, useRef, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogIconCloseButton,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ScrollAreaDialogBody } from "@/components/ui/scroll-area";
import { Label } from "@/components/ui/label";
import { M3Select } from "@/components/ui/select";
import {
  PREPROCESSING_STEPS,
  getPreprocessingConfig,
  newStepId,
  type PreprocessingStep,
  type PreprocessingStepConfig,
} from "./preprocessingTypes";
import { BatchImagePreviewLightbox } from "../annotate/BatchImagePreviewLightbox";
import {
  PreviewCanvasFrame,
  StepOptionCard,
  ParamNumberInput,
} from "./VersionStepPreviewShared";
import { drawImageToCanvas, drawPlaceholderImage } from "./versionStepPreviewUtils";
import {
  drawProcessedPreprocessing,
  drawProcessedPreprocessingFromPlaceholder,
} from "./versionStepPreviewCanvas";

interface PreprocessingDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  steps: PreprocessingStep[];
  onConfirm: (steps: PreprocessingStep[]) => void;
  /** 用于预览的数据集样例图片 URL */
  sampleImageUrl?: string;
}

export function PreprocessingDialog({
  open,
  onOpenChange,
  steps,
  onConfirm,
  sampleImageUrl,
}: PreprocessingDialogProps) {
  const { t } = useTranslation("projects");
  const { t: tc } = useTranslation("common");
  const [localSteps, setLocalSteps] = useState<PreprocessingStep[]>(() => [
    ...steps,
  ]);
  const [previewType, setPreviewType] = useState<string | null>(null);

  const usedTypes = new Set(localSteps.map((s) => s.type));

  function handleCardClick(config: PreprocessingStepConfig) {
    if (config.locked) return;
    setPreviewType(config.type);
  }

  function handleApply(config: PreprocessingStepConfig, params: Record<string, unknown>) {
    const existing = localSteps.find((s) => s.type === config.type);
    if (existing) {
      setLocalSteps((prev) =>
        prev.map((s) =>
          s.type === config.type ? { ...s, params: { ...params } } : s,
        ),
      );
    } else {
      setLocalSteps((prev) => [
        ...prev,
        { id: newStepId(), type: config.type, params: { ...params } },
      ]);
    }
    setPreviewType(null);
  }

  function handleRemoveFromPreview(type: string) {
    setLocalSteps((prev) => prev.filter((s) => s.type !== type));
    setPreviewType(null);
  }

  function handleConfirm() {
    onConfirm(localSteps);
    onOpenChange(false);
  }

  function handleCancel() {
    setLocalSteps([...steps]);
    setPreviewType(null);
    onOpenChange(false);
  }

  const previewingConfig = previewType
    ? getPreprocessingConfig(previewType as PreprocessingStepConfig["type"])
    : undefined;
  const previewingStep = previewType
    ? localSteps.find((s) => s.type === previewType)
    : undefined;

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) handleCancel(); }}>
      <DialogContent
        className={cn(
          "flex h-[min(85vh,720px)] max-h-[min(85vh,720px)] flex-col gap-0 overflow-hidden p-0",
          previewType ? "sm:max-w-3xl" : "sm:max-w-2xl",
        )}
        showCloseButton={!previewType}
      >
        {previewType && previewingConfig ? (
          <PreprocessingPreviewView
            key={previewType}
            config={previewingConfig}
            existingStep={previewingStep}
            sampleImageUrl={sampleImageUrl}
            onApply={(params) => handleApply(previewingConfig, params)}
            onRemove={() => handleRemoveFromPreview(previewingConfig.type)}
            onBack={() => setPreviewType(null)}
          />
        ) : (
          <>
            <DialogHeader className="shrink-0 px-6 pt-6 pb-4">
              <DialogTitle className="flex items-center gap-2 text-base">
                <i className="fas fa-wand-magic-sparkles text-primary" aria-hidden />
                {t("versionsPage.dialog.preprocessingTitle")}
              </DialogTitle>
            </DialogHeader>

            <ScrollAreaDialogBody>
              <p className="text-xs text-muted-foreground">
                {t("versionsPage.dialog.preprocessingDesc")}
              </p>

              <div className="divider my-1 h-px bg-border" />

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                {PREPROCESSING_STEPS.map((config) => (
                  <StepOptionCard
                    key={config.type}
                    label={config.label}
                    icon={config.icon}
                    locked={config.locked}
                    isUsed={usedTypes.has(config.type)}
                    onClick={() => handleCardClick(config)}
                  />
                ))}
              </div>
            </ScrollAreaDialogBody>

            <DialogFooter className="mx-0 mb-0 shrink-0 border-t-0">
              <Button variant="ghost" size="sm" onClick={handleCancel}>
                {tc("cancel")}
              </Button>
              <Button size="sm" onClick={handleConfirm}>
                {t("versionsPage.dialog.confirm")}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

/* ═══════════════════════════════════════════
   预处理预览/配置视图
   左侧：图片前后对比  右侧：描述 + 参数
   ═══════════════════════════════════════════ */

function PreprocessingPreviewView({
  config,
  existingStep,
  sampleImageUrl,
  onApply,
  onRemove,
  onBack,
}: {
  config: PreprocessingStepConfig;
  existingStep?: PreprocessingStep;
  sampleImageUrl?: string;
  onApply: (params: Record<string, unknown>) => void;
  onRemove: () => void;
  onBack: () => void;
}) {
  const { t } = useTranslation("projects");
  const { t: tc } = useTranslation("common");
  const [params, setParams] = useState<Record<string, unknown>>(() => ({
    ...(existingStep?.params ?? config.defaultParams),
  }));
  const [lightbox, setLightbox] = useState<{ src: string; label: string } | null>(
    null,
  );
  const isAlreadyApplied = !!existingStep;

  const originalCanvasRef = useRef<HTMLCanvasElement>(null);
  const adjustedCanvasRef = useRef<HTMLCanvasElement>(null);
  const loadedImageRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    const origCanvas = originalCanvasRef.current;
    const adjCanvas = adjustedCanvasRef.current;
    if (!origCanvas || !adjCanvas) return;

    const origCtx = origCanvas.getContext("2d");
    const adjCtx = adjCanvas.getContext("2d");
    if (!origCtx || !adjCtx) return;

    function renderCanvases(sampleImg: HTMLImageElement | null) {
      const w = sampleImg ? Math.min(sampleImg.naturalWidth, 320) : 200;
      const h = sampleImg
        ? Math.round((sampleImg.naturalHeight / sampleImg.naturalWidth) * w)
        : 150;

      origCanvas!.width = w;
      origCanvas!.height = h;
      adjCanvas!.width = w;
      adjCanvas!.height = h;

      if (sampleImg) {
        if (config.type === "auto-orient") {
          drawRotatedImage(origCtx!, sampleImg, w, h, Math.PI / 2);
          drawImageToCanvas(adjCtx!, sampleImg, w, h);
        } else {
          drawImageToCanvas(origCtx!, sampleImg, w, h);
          drawProcessedPreprocessing(adjCtx!, sampleImg, w, h, config.type, params);
        }
      } else if (config.type === "auto-orient") {
        drawRotatedPlaceholder(origCtx!, w, h, Math.PI / 2);
        drawPlaceholderImage(adjCtx!, w, h);
      } else {
        drawPlaceholderImage(origCtx!, w, h);
        drawProcessedPreprocessingFromPlaceholder(adjCtx!, w, h, config.type, params);
      }
    }

    renderCanvases(loadedImageRef.current);

    if (!sampleImageUrl) {
      loadedImageRef.current = null;
      renderCanvases(null);
      return;
    }

    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      loadedImageRef.current = img;
      renderCanvases(img);
    };
    img.onerror = () => {
      loadedImageRef.current = null;
      renderCanvases(null);
    };
    img.src = sampleImageUrl;

    return () => {
      img.onload = null;
      img.onerror = null;
    };
  }, [sampleImageUrl, config.type, params]);

  function handleParamChange(key: string, value: unknown) {
    setParams((prev) => ({ ...prev, [key]: value }));
  }

  return (
    <>
      <DialogIconCloseButton onClick={onBack} />

      <DialogHeader className="shrink-0 px-6 pt-5 pb-3 pr-12">
        <DialogTitle className="flex items-center gap-2 text-base">
          <i className={cn("far", config.icon, "text-primary")} aria-hidden />
          {config.label}
        </DialogTitle>
      </DialogHeader>

      <div className="flex flex-1 min-h-0 flex-col gap-4 overflow-y-auto px-6 py-4">
        <div className="flex flex-col gap-4 md:flex-row">
          {/* 左侧：前后对比（上下排列） */}
          <div className="flex shrink-0 flex-col gap-3 md:w-85">
            <PreviewCanvasFrame
              canvasRef={originalCanvasRef}
              caption={t("versionsPage.stepPreview.original")}
              previewLabel={t("versionsPage.dialog.previewOriginal", { label: config.label })}
              previewSrc={
                config.type !== "auto-orient" ? sampleImageUrl : undefined
              }
              onPreview={(src, label) => setLightbox({ src, label })}
            />
            <PreviewCanvasFrame
              canvasRef={adjustedCanvasRef}
              caption={t("versionsPage.stepPreview.processed")}
              previewLabel={t("versionsPage.dialog.previewProcessed", { label: config.label })}
              borderClassName="border-primary/30"
              onPreview={(src, label) => setLightbox({ src, label })}
            />
          </div>

          {/* 右侧：描述 + 设置 */}
          <div className="flex flex-1 flex-col gap-3">
            <p className="text-sm leading-relaxed text-muted-foreground">
              {config.description}
            </p>

            {config.params && config.params.length > 0 && (
              <div className="rounded-md border bg-muted/20 p-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  {config.params.map((param) => (
                    <div key={param.key} className="flex flex-col gap-1">
                      <Label className="text-xs text-muted-foreground">
                        {param.label}
                        {param.unit && (
                          <span className="ml-1 text-muted-foreground/60">
                            ({param.unit})
                          </span>
                        )}
                      </Label>
                      {param.type === "number" && (
                        <ParamNumberInput
                          value={params[param.key] as number | undefined}
                          defaultValue={param.default as number}
                          min={param.min}
                          max={param.max}
                          step={param.step}
                          onChange={(val) => handleParamChange(param.key, val)}
                          className="h-8 text-xs"
                        />
                      )}
                      {param.type === "select" && (
                        <M3Select
                          value={String(params[param.key] ?? param.default)}
                          onValueChange={(val) =>
                            handleParamChange(param.key, val)
                          }
                          options={
                            param.options?.map((opt) => ({
                              value: String(opt.value),
                              label: opt.label,
                            })) ?? []
                          }
                          aria-label={param.label}
                          className="w-full"
                          compact
                        />
                      )}
                      {param.type === "boolean" && (
                        <label className="flex items-center gap-2 text-xs">
                          <input
                            type="checkbox"
                            checked={
                              (params[param.key] as boolean) ??
                              (param.default as boolean)
                            }
                            onChange={(e) =>
                              handleParamChange(param.key, e.target.checked)
                            }
                            className="size-3.5"
                          />
                          {param.label}
                        </label>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between px-6 py-3">
        <div>
          {isAlreadyApplied && (
            <Button
              variant="ghost"
              size="sm"
              className="text-destructive hover:text-destructive hover:bg-destructive/10"
              onClick={onRemove}
            >
              <i className="far fa-trash-can mr-1.5 text-xs" aria-hidden />
              {t("versionsPage.dialog.remove")}
            </Button>
          )}
        </div>
        <div className="flex gap-2">
          <Button variant="ghost" size="sm" onClick={onBack}>
            {tc("back")}
          </Button>
          <Button size="sm" onClick={() => onApply(params)}>
            <i
              className={cn(
                "far",
                isAlreadyApplied ? "fa-check" : "fa-plus",
                "mr-1.5 text-xs",
              )}
              aria-hidden
            />
            {isAlreadyApplied ? t("versionsPage.dialog.update") : t("versionsPage.dialog.apply")}
          </Button>
        </div>
      </div>

      {lightbox ? (
        <BatchImagePreviewLightbox
          image={{
            id: "preprocessing-preview",
            name: lightbox.label,
            previewUrl: lightbox.src,
            annotated: false,
          }}
          onClose={() => setLightbox(null)}
        />
      ) : null}
    </>
  );
}

/* ═══════════════════════════════════════════
   Canvas 绘制工具
   ═══════════════════════════════════════════ */

function drawRotatedImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  w: number,
  h: number,
  angle: number,
) {
  ctx.fillStyle = "#1a1a1a";
  ctx.fillRect(0, 0, w, h);
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.rotate(angle);
  ctx.drawImage(img, -w / 2, -h / 2, w, h);
  ctx.restore();
}

function drawRotatedPlaceholder(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  angle: number,
) {
  const temp = document.createElement("canvas");
  temp.width = w;
  temp.height = h;
  const tempCtx = temp.getContext("2d")!;
  drawPlaceholderImage(tempCtx, w, h);
  ctx.fillStyle = "#1a1a1a";
  ctx.fillRect(0, 0, w, h);
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.rotate(angle);
  ctx.drawImage(temp, -w / 2, -h / 2);
  ctx.restore();
}

