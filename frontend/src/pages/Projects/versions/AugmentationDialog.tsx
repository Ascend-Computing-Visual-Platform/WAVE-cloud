import { useState } from "react";
import { cn } from "@/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollAreaFill } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AUGMENTATION_STEPS,
  getAugmentationConfig,
  newAugStepId,
  type AugmentationStep,
  type AugmentationStepConfig,
} from "./augmentationTypes";

interface AugmentationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  steps: AugmentationStep[];
  onConfirm: (steps: AugmentationStep[]) => void;
}

const IMAGE_STEPS = AUGMENTATION_STEPS.filter((s) => s.group === "image");
const BBOX_STEPS = AUGMENTATION_STEPS.filter((s) => s.group === "bbox");

export function AugmentationDialog({
  open,
  onOpenChange,
  steps,
  onConfirm,
}: AugmentationDialogProps) {
  const [localSteps, setLocalSteps] = useState<AugmentationStep[]>(() => [
    ...steps,
  ]);
  const [configuring, setConfiguring] = useState<string | null>(null);

  const usedTypes = new Set(localSteps.map((s) => s.type));

  function handleAddStep(config: AugmentationStepConfig) {
    if (config.locked) return;
    const newStep: AugmentationStep = {
      id: newAugStepId(),
      type: config.type,
      params: { ...config.defaultParams },
    };
    setLocalSteps((prev) => [...prev, newStep]);
    if (config.params && config.params.length > 0) {
      setConfiguring(newStep.id);
    }
  }

  function handleRemoveStep(id: string) {
    setLocalSteps((prev) => prev.filter((s) => s.id !== id));
    if (configuring === id) setConfiguring(null);
  }

  function handleParamChange(id: string, key: string, value: unknown) {
    setLocalSteps((prev) =>
      prev.map((s) =>
        s.id === id ? { ...s, params: { ...s.params, [key]: value } } : s,
      ),
    );
  }

  function handleConfirm() {
    onConfirm(localSteps);
    onOpenChange(false);
  }

  function handleCancel() {
    setLocalSteps([...steps]);
    setConfiguring(null);
    onOpenChange(false);
  }

  const editingStep = localSteps.find((s) => s.id === configuring);
  const editingConfig = editingStep
    ? getAugmentationConfig(editingStep.type)
    : undefined;

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) handleCancel(); }}>
      <DialogContent
        className="flex max-h-[80vh] min-h-0 flex-col overflow-hidden sm:max-w-2xl"
        showCloseButton
      >
        <DialogHeader className="shrink-0">
          <DialogTitle className="flex items-center gap-2 text-base">
            <i className="far fa-images text-primary" aria-hidden />
            数据增强选项
          </DialogTitle>
        </DialogHeader>

        <ScrollAreaFill className="min-h-0 flex-1">
          <div className="pr-3 pb-2">
            <p className="text-xs text-muted-foreground">
              数据增强为模型生成更多训练样本，提升模型泛化能力。
            </p>

            <div className="divider my-1 h-px bg-border" />

            {/* 已选步骤列表 */}
            {localSteps.length > 0 && (
              <div className="rounded-lg border border-border overflow-hidden">
                {localSteps.map((step) => {
                  const config = getAugmentationConfig(step.type);
                  if (!config) return null;
                  const isConfiguring = configuring === step.id;
                  return (
                    <div key={step.id}>
                      <div
                        className={cn(
                          "flex items-center gap-3 px-3 py-2.5",
                          isConfiguring && "bg-muted/50",
                        )}
                        style={{
                          borderTop:
                            localSteps.indexOf(step) > 0
                              ? "1px solid var(--border)"
                              : undefined,
                        }}
                      >
                        <i
                          className={cn("far", config.icon, "w-5 text-center text-muted-foreground")}
                          aria-hidden
                        />
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-medium">{config.label}</div>
                          <div className="text-xs text-muted-foreground truncate">
                            {augStepSummary(step)}
                          </div>
                        </div>
                        <div className="flex items-center gap-1">
                          {config.params && config.params.length > 0 && (
                            <button
                              type="button"
                              className="text-xs font-medium text-primary hover:underline"
                              onClick={() =>
                                setConfiguring(isConfiguring ? null : step.id)
                              }
                            >
                              {isConfiguring ? "收起" : "编辑"}
                            </button>
                          )}
                          <button
                            type="button"
                            className="flex size-7 items-center justify-center rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition-colors"
                            onClick={() => handleRemoveStep(step.id)}
                            aria-label="移除"
                          >
                            <i className="far fa-times text-xs" aria-hidden />
                          </button>
                        </div>
                      </div>
                      {isConfiguring && editingStep && editingConfig && (
                        <div className="px-3 pb-3 pt-1 bg-muted/30">
                          <div className="grid gap-2.5 sm:grid-cols-2">
                            {editingConfig.params?.map((param) => (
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
                                  <Input
                                    type="number"
                                    value={
                                      (editingStep.params[param.key] as number) ??
                                      (param.default as number)
                                    }
                                    min={param.min}
                                    max={param.max}
                                    step={param.step}
                                    onChange={(e) =>
                                      handleParamChange(
                                        editingStep.id,
                                        param.key,
                                        parseFloat(e.target.value) || 0,
                                      )
                                    }
                                    className="h-8 text-xs"
                                    variant="outlined"
                                  />
                                )}
                                {param.type === "select" && (
                                  <Select
                                    value={String(
                                      editingStep.params[param.key] ?? param.default,
                                    )}
                                    onValueChange={(val) =>
                                      handleParamChange(editingStep.id, param.key, val)
                                    }
                                  >
                                    <SelectTrigger size="sm" className="w-full text-xs">
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                      {param.options?.map((opt) => (
                                        <SelectItem
                                          key={String(opt.value)}
                                          value={String(opt.value)}
                                        >
                                          {opt.label}
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            <div className="divider my-1 h-px bg-border" />

            {/* 图像级增强 */}
            <h3 className="text-sm font-semibold text-foreground">图像级增强</h3>
            <div className="mt-2 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
              {IMAGE_STEPS.map((config) => (
                <StepCard
                  key={config.type}
                  config={config}
                  isUsed={usedTypes.has(config.type)}
                  onClick={() => handleAddStep(config)}
                />
              ))}
            </div>

            {/* 边界框级增强 */}
            <h3 className="mt-3 flex items-center gap-1.5 text-sm font-semibold text-foreground">
              <i className="fas fa-level-up text-xs text-muted-foreground" aria-hidden />
              边界框级增强
            </h3>
            <div className="mt-2 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
              {BBOX_STEPS.map((config) => (
                <StepCard
                  key={config.type}
                  config={config}
                  isUsed={usedTypes.has(config.type)}
                  onClick={() => handleAddStep(config)}
                />
              ))}
            </div>
          </div>
        </ScrollAreaFill>

        <DialogFooter className="shrink-0">
          <Button variant="ghost" size="sm" onClick={handleCancel}>
            取消
          </Button>
          <Button size="sm" onClick={handleConfirm}>
            确认
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** 单个增强方法卡片 */
function StepCard({
  config,
  isUsed,
  onClick,
}: {
  config: AugmentationStepConfig;
  isUsed: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={config.locked || isUsed}
      onClick={onClick}
      className={cn(
        "group relative flex flex-col items-center gap-2 rounded-lg border p-3 text-center transition-all",
        config.locked
          ? "border-border bg-muted/30 opacity-60 cursor-not-allowed"
          : isUsed
            ? "border-primary/30 bg-primary/5 cursor-default"
            : "border-border bg-card hover:border-primary/50 hover:bg-primary/5 cursor-pointer",
      )}
    >
      <div className="relative size-14 overflow-hidden rounded-md bg-muted">
        <div className="flex size-full items-center justify-center text-xl text-muted-foreground">
          <i className={cn("far", config.icon)} aria-hidden />
        </div>
        {config.locked && (
          <div className="absolute inset-0 flex items-center justify-center bg-background/60">
            <i className="fas fa-lock text-xs text-muted-foreground" aria-hidden />
          </div>
        )}
        {isUsed && !config.locked && (
          <div className="absolute inset-0 flex items-center justify-center bg-primary/10">
            <i className="fas fa-check text-xs text-primary" aria-hidden />
          </div>
        )}
      </div>
      <span className="text-xs font-medium leading-tight">{config.label}</span>
      {config.locked && (
        <span className="text-[10px] text-muted-foreground">升级后可用</span>
      )}
    </button>
  );
}

/** 生成增强步骤摘要文本 */
function augStepSummary(step: AugmentationStep): string {
  switch (step.type) {
    case "flip": {
      const dir = (step.params.direction as string) ?? "horizontal";
      return dir === "horizontal" ? "水平翻转" : dir === "vertical" ? "垂直翻转" : "水平+垂直";
    }
    case "rotate-90":
      return "90° 随机旋转";
    case "crop": {
      const minArea = (step.params.min_area as number) ?? 0.5;
      return `最小面积 ${(minArea * 100).toFixed(0)}%`;
    }
    case "rotation": {
      const deg = (step.params.degrees as number) ?? 15;
      return `±${deg}°`;
    }
    case "shear": {
      const deg = (step.params.degrees as number) ?? 10;
      return `±${deg}°`;
    }
    case "grayscale": {
      const prob = (step.params.probability as number) ?? 0.5;
      return `概率 ${(prob * 100).toFixed(0)}%`;
    }
    case "hue": {
      const range = (step.params.range as number) ?? 20;
      return `±${range}°`;
    }
    case "saturation": {
      const range = (step.params.range as number) ?? 0.3;
      return `±${(range * 100).toFixed(0)}%`;
    }
    case "brightness": {
      const range = (step.params.range as number) ?? 0.2;
      return `±${(range * 100).toFixed(0)}%`;
    }
    case "exposure": {
      const range = (step.params.range as number) ?? 0.2;
      return `±${(range * 100).toFixed(0)}%`;
    }
    case "blur": {
      const kernel = (step.params.max_kernel as number) ?? 5;
      return `最大核 ${kernel}px`;
    }
    case "noise": {
      const std = (step.params.std as number) ?? 25;
      return `标准差 ${std}`;
    }
    default:
      return "已添加";
  }
}
