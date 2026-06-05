import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

type SplitType = "train" | "val" | "test" | "unlabeled";

export function BulkSplitDialog({
  open,
  onOpenChange,
  selectedCount,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedCount: number;
  onConfirm: (split: SplitType) => Promise<void>;
}) {
  const [selectedSplit, setSelectedSplit] = useState<SplitType>("train");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    setLoading(true);
    try {
      await onConfirm(selectedSplit);
    } finally {
      setLoading(false);
    }
  };

  const splits: { value: SplitType; label: string; description: string; icon: string }[] = [
    {
      value: "train",
      label: "训练集",
      description: "用于模型训练的数据",
      icon: "fa-dumbbell",
    },
    {
      value: "val",
      label: "验证集",
      description: "用于模型验证和调参",
      icon: "fa-check-double",
    },
    {
      value: "test",
      label: "测试集",
      description: "用于最终模型评估",
      icon: "fa-flask",
    },
    {
      value: "unlabeled",
      label: "未标注",
      description: "尚未划分的数据",
      icon: "fa-question",
    },
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>更改数据集划分</DialogTitle>
          <DialogDescription>
            将选中的 {selectedCount} 张图片分配到不同的数据集
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-3 py-4">
          {splits.map((split) => (
            <button
              key={split.value}
              type="button"
              className={cn(
                "flex items-center gap-3 rounded-lg border p-3 text-left transition-colors",
                selectedSplit === split.value
                  ? "border-primary bg-primary/10"
                  : "border-[var(--outline-variant)] hover:bg-[var(--state-hover)]",
              )}
              onClick={() => setSelectedSplit(split.value)}
            >
              <div
                className={cn(
                  "flex size-10 items-center justify-center rounded-full",
                  selectedSplit === split.value
                    ? "bg-primary text-primary-foreground"
                    : "bg-[var(--surface-container-high)] text-muted-foreground",
                )}
              >
                <i className={cn("far", split.icon)} aria-hidden />
              </div>
              <div className="flex-1">
                <p className="font-medium">{split.label}</p>
                <p className="text-sm text-muted-foreground">{split.description}</p>
              </div>
              {selectedSplit === split.value ? (
                <i className="far fa-check text-primary" aria-hidden />
              ) : null}
            </button>
          ))}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={loading}
          >
            取消
          </Button>
          <Button
            type="button"
            onClick={() => {
              void handleSubmit();
            }}
            disabled={loading}
          >
            {loading ? "处理中..." : "确认"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
