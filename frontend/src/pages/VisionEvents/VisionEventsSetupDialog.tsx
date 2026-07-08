import { useEffect, useState, startTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollAreaFill } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { createVisionUseCase, type VisionUseCase } from "./visionEventsStorage";
import { VisionEventsSendEventsStep } from "./VisionEventsSendEventsStep";

const STEPS = [
  { label: "命名用例", stepText: "第 1 步，共 2 步" },
  { label: "发送事件", stepText: "第 2 步，共 2 步" },
] as const;

export function VisionEventsSetupDialog({
  open,
  onOpenChange,
  onCreated,
  initialStep = 0,
  initialUseCaseName = "",
  createOnFinish = true,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated?: (useCase: VisionUseCase) => void;
  /** 从列表「配置接入」打开时直接进入第 2 步 */
  initialStep?: 0 | 1;
  initialUseCaseName?: string;
  /** 为 false 时仅展示接入指引，不重复创建用例 */
  createOnFinish?: boolean;
}) {
  const [step, setStep] = useState(initialStep);
  const [useCaseName, setUseCaseName] = useState(initialUseCaseName);

  useEffect(() => {
    if (!open) return;
    startTransition(() => {
      setStep(initialStep);
      setUseCaseName(initialUseCaseName);
    });
  }, [open, initialStep, initialUseCaseName]);

  function resetAndClose(nextOpen: boolean) {
    if (!nextOpen) {
      setStep(0);
      setUseCaseName("");
    }
    onOpenChange(nextOpen);
  }

  function onContinue() {
    if (step === 0) {
      if (!useCaseName.trim()) return;
      setStep(1);
      return;
    }
    const name = useCaseName.trim();
    if (createOnFinish) {
      const created = createVisionUseCase(name);
      onCreated?.(created);
      toast.success(`视觉事件用例「${name}」已创建`);
    } else {
      toast.success(`用例「${name}」接入说明已就绪`);
    }
    resetAndClose(false);
  }

  const canContinueStep0 = useCaseName.trim().length > 0;

  return (
    <Dialog open={open} onOpenChange={resetAndClose}>
      <DialogContent
        showCloseButton={false}
        className={cn(
          "!flex max-h-[min(90vh,800px)] w-full max-w-2xl flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl",
        )}
      >
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="absolute right-5 top-5 z-50 size-6 rounded-full p-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
          aria-label="关闭"
          onClick={() => resetAndClose(false)}
        >
          <i className="fas fa-times text-sm" aria-hidden />
        </Button>

        <div className="flex shrink-0 items-center gap-3 border-b border-[var(--divider)] py-4 pl-6 pr-12">
          <div className="flex items-center gap-1.5" aria-hidden>
            {STEPS.map((_, i) => (
              <span
                key={i}
                className={cn(
                  "size-1.5 rounded-full transition-colors",
                  i <= step ? "bg-primary" : "bg-muted-foreground/30",
                )}
              />
            ))}
          </div>
          <DialogTitle className="m-0 text-xs font-medium text-muted-foreground">
            {STEPS[step].stepText}：{STEPS[step].label}
          </DialogTitle>
        </div>

        <ScrollAreaFill className="min-h-0 flex-1">
          <div className="flex flex-col gap-4 px-6 pb-6 pt-4">
            {step === 0 ? (
              <>
                <div className="flex flex-col gap-1">
                  <h3 className="text-lg font-semibold text-foreground">你想监控什么？</h3>
                  <p className="text-sm text-muted-foreground">
                    为此用例命名。相关事件将分组在一起，便于统一筛选与搜索。
                  </p>
                </div>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="vision-use-case-name">用例名称</Label>
                  <Input
                    id="vision-use-case-name"
                    placeholder="例如：产线质检"
                    value={useCaseName}
                    onChange={(e) => setUseCaseName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && canContinueStep0) onContinue();
                    }}
                  />
                </div>
              </>
            ) : (
              <VisionEventsSendEventsStep useCaseName={useCaseName} />
            )}
          </div>
        </ScrollAreaFill>

        <div className="flex w-full shrink-0 items-center gap-2 border-t border-[var(--divider)] px-6 py-4">
          {step > 0 ? (
            <Button
              type="button"
              variant="ghost"
              className="shrink-0 gap-2"
              onClick={() => (createOnFinish ? setStep(0) : resetAndClose(false))}
            >
              <i className="far fa-arrow-left text-xs" aria-hidden />
              {createOnFinish ? "返回" : "关闭"}
            </Button>
          ) : null}
          <Button
            type="button"
            className="ml-auto shrink-0 gap-2"
            disabled={step === 0 && !canContinueStep0}
            onClick={onContinue}
          >
            {step === 0 ? (
              <>
                继续
                <i className="far fa-arrow-right text-xs" aria-hidden />
              </>
            ) : (
              <>
                打开用例
                <i className="far fa-arrow-right text-xs" aria-hidden />
              </>
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
