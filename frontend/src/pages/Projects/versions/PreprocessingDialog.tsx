import { useState } from "react";
import { useTranslation } from "react-i18next";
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
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  PREPROCESSING_STEPS,
  getPreprocessingConfig,
  newStepId,
  type PreprocessingStep,
  type PreprocessingStepConfig,
} from "./preprocessingTypes";

interface PreprocessingDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** 当前已选步骤 */
  steps: PreprocessingStep[];
  /** 确认选择 */
  onConfirm: (steps: PreprocessingStep[]) => void;
}

export function PreprocessingDialog({
  open,
  onOpenChange,
  steps,
  onConfirm,
}: PreprocessingDialogProps) {
  const { t } = useTranslation("projects");
  const [localSteps, setLocalSteps] = useState<PreprocessingStep[]>(() => [
    ...steps,
  ]);
  const [configuring, setConfiguring] = useState<string | null>(null);

  const usedTypes = new Set(localSteps.map((s) => s.type));

  function handleAddStep(config: PreprocessingStepConfig) {
    if (config.locked) return;
    const newStep: PreprocessingStep = {
      id: newStepId(),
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

  function handleParamChange(
    id: string,
    key: string,
    value: unknown,
  ) {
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
    ? getPreprocessingConfig(editingStep.type)
    : undefined;

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) handleCancel(); }}>
      <DialogContent className="sm:max-w-2xl" showCloseButton>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <i className="fas fa-wand-magic-sparkles text-primary" aria-hidden />
            预处理选项
          </DialogTitle>
        </DialogHeader>

        <p className="text-xs text-muted-foreground">
          预处理可以缩短训练时间并提升推理速度。选择要应用的预处理步骤。
        </p>

        <div className="divider my-1 h-px bg-border" />

        {/* 已选步骤列表 (超出高度时可滚动) */}
        {localSteps.length > 0 && (
          <ScrollArea className="max-h-48 rounded-lg border border-border">
            <div className="flex flex-col gap-0">
            {localSteps.map((step) => {
              const config = getPreprocessingConfig(step.type);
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
                        {stepSummary(step, config, t)}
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
                                  handleParamChange(
                                    editingStep.id,
                                    param.key,
                                    val,
                                  )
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
                            {param.type === "boolean" && (
                              <label className="flex items-center gap-2 text-xs">
                                <input
                                  type="checkbox"
                                  checked={
                                    (editingStep.params[param.key] as boolean) ??
                                    (param.default as boolean)
                                  }
                                  onChange={(e) =>
                                    handleParamChange(
                                      editingStep.id,
                                      param.key,
                                      e.target.checked,
                                    )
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
              );
            })}
            </div>
          </ScrollArea>
        )}

        <div className="divider my-1 h-px bg-border" />

        {/* 可选预处理方法网格 */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
          {PREPROCESSING_STEPS.map((config) => {
            const isUsed = usedTypes.has(config.type);
            return (
              <button
                key={config.type}
                type="button"
                disabled={config.locked || isUsed}
                onClick={() => handleAddStep(config)}
                className={cn(
                  "group relative flex flex-col items-center gap-2 rounded-lg border p-3 text-center transition-all",
                  config.locked
                    ? "border-border bg-muted/30 opacity-60 cursor-not-allowed"
                    : isUsed
                      ? "border-primary/30 bg-primary/5 cursor-default"
                      : "border-border bg-card hover:border-primary/50 hover:bg-primary/5 cursor-pointer",
                )}
              >
                {/* 预览图 */}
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
                <span className="text-xs font-medium leading-tight">
                  {config.label}
                </span>
                {config.locked && (
                  <span className="text-[10px] text-muted-foreground">
                    升级后可用
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <DialogFooter>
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

/** 生成步骤摘要文本 */
function stepSummary(
  step: PreprocessingStep,
  config: PreprocessingStepConfig,
  t: (key: string) => string,
): string {
  switch (step.type) {
    case "auto-orient":
      return t("versionsPage.applied") || "已应用";
    case "resize": {
      const w = (step.params.width as number) ?? 512;
      const h = (step.params.height as number) ?? 512;
      const strategy = (step.params.strategy as string) ?? "stretch";
      const strategyLabel =
        strategy === "stretch"
          ? "拉伸"
          : strategy === "fit"
            ? "填充"
            : "裁剪";
      return `${strategyLabel}至 ${w}×${h}`;
    }
    case "grayscale":
      return "已应用";
    case "contrast": {
      const method = (step.params.method as string) ?? "clahe";
      return method === "clahe" ? "CLAHE 自适应" : "直方图均衡化";
    }
    case "random-sample": {
      const ratio = (step.params.ratio as number) ?? 0.5;
      return `采样 ${(ratio * 100).toFixed(0)}%`;
    }
    default:
      return config.description;
  }
}
