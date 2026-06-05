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

export function BulkDeleteDialog({
  open,
  onOpenChange,
  selectedCount,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedCount: number;
  onConfirm: () => Promise<void>;
}) {
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    setLoading(true);
    try {
      await onConfirm();
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>删除图像</DialogTitle>
          <DialogDescription>
            确定要删除选中的 {selectedCount} 张图像吗？此操作不可撤销。
          </DialogDescription>
        </DialogHeader>

        <div className="py-4">
          <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-4">
            <div className="flex items-start gap-3">
              <i className="far fa-exclamation-triangle mt-0.5 text-destructive" aria-hidden />
              <div>
                <p className="font-medium text-destructive">警告</p>
                <p className="text-sm text-muted-foreground">
                  删除后将无法恢复。图像文件和相关的标注数据都将被永久删除。
                </p>
              </div>
            </div>
          </div>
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
            variant="destructive"
            onClick={() => {
              void handleSubmit();
            }}
            disabled={loading}
          >
            {loading ? "删除中..." : `删除 ${selectedCount} 张图像`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
