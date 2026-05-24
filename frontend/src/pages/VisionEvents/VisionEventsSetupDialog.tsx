import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

const STEPS = [
  { title: "命名用例", description: "第 1 步，共 2 步" },
  { title: "关联工作流", description: "第 2 步，共 2 步" },
] as const;

export function VisionEventsSetupDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [step, setStep] = useState(0);
  const [useCaseName, setUseCaseName] = useState("");
  const [workflowName, setWorkflowName] = useState("");

  function resetAndClose(nextOpen: boolean) {
    if (!nextOpen) {
      setStep(0);
      setUseCaseName("");
      setWorkflowName("");
    }
    onOpenChange(nextOpen);
  }

  function onContinue() {
    if (step === 0) {
      if (!useCaseName.trim()) return;
      setStep(1);
      return;
    }
    if (!workflowName.trim()) return;
    toast.success(`视觉事件用例「${useCaseName.trim()}」已创建`);
    resetAndClose(false);
  }

  const canContinue = step === 0 ? useCaseName.trim().length > 0 : workflowName.trim().length > 0;

  return (
    <Dialog open={open} onOpenChange={resetAndClose}>
      <DialogContent
        showCloseButton
        className="gap-0 overflow-visible p-0 sm:max-w-2xl"
      >
        <div className="sticky top-0 z-20 flex items-center gap-3 rounded-t-[var(--radius-xl)] border-b border-border bg-popover py-4 pl-6 pr-12">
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
          <span className="text-xs font-medium text-muted-foreground">
            {STEPS[step].description}：{STEPS[step].title}
          </span>
        </div>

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
                    if (e.key === "Enter" && canContinue) onContinue();
                  }}
                />
              </div>
            </>
          ) : (
            <>
              <div className="flex flex-col gap-1">
                <h3 className="text-lg font-semibold text-foreground">关联工作流</h3>
                <p className="text-sm text-muted-foreground">
                  选择或命名将产生视觉事件的工作流。
                </p>
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="vision-workflow-name">工作流名称</Label>
                <Input
                  id="vision-workflow-name"
                  placeholder="例如：Custom Workflow"
                  value={workflowName}
                  onChange={(e) => setWorkflowName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && canContinue) onContinue();
                  }}
                />
              </div>
            </>
          )}
        </div>

        <div className="sticky bottom-0 z-10 flex justify-end rounded-b-[var(--radius-xl)] border-t border-border bg-popover px-6 py-4">
          {step > 0 ? (
            <Button variant="ghost" className="mr-auto" onClick={() => setStep(0)}>
              上一步
            </Button>
          ) : null}
          <Button className="gap-2" disabled={!canContinue} onClick={onContinue}>
            {step === 0 ? "继续" : "完成"}
            <i className="far fa-arrow-right text-xs" aria-hidden />
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
