import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type TagMode = "add" | "replace" | "remove";

export function BulkTagDialog({
  open,
  onOpenChange,
  selectedCount,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedCount: number;
  onConfirm: (tags: string[], mode: TagMode) => Promise<void>;
}) {
  const [tagInput, setTagInput] = useState("");
  const [mode, setMode] = useState<TagMode>("add");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    const tags = tagInput
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
    if (tags.length === 0) return;

    setLoading(true);
    try {
      await onConfirm(tags, mode);
    } finally {
      setLoading(false);
    }
  };

  const modes: { value: TagMode; label: string }[] = [
    { value: "add", label: "添加" },
    { value: "replace", label: "替换" },
    { value: "remove", label: "移除" },
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="border-0 shadow-none sm:max-w-md">
        <DialogHeader>
          <DialogTitle>添加标签与元数据</DialogTitle>
        </DialogHeader>

        <div className="flex flex-col gap-4 py-4">
          <div className="flex flex-wrap gap-2">
            {modes.map((m) => (
              <Button
                key={m.value}
                type="button"
                variant={mode === m.value ? "default" : "outline"}
                size="sm"
                className="gap-1.5"
                onClick={() => setMode(m.value)}
              >
                {m.label}
              </Button>
            ))}
          </div>

          <Input
            id="tag-input"
            value={tagInput}
            onChange={(e) => setTagInput(e.target.value)}
            placeholder="cat, dog, bird"
            variant="outlined"
            className="focus-visible:border focus-visible:border-(--outline-variant)"
            aria-label={`为选中的 ${selectedCount} 张图片输入标签`}
          />
        </div>

        <DialogFooter className="border-0 bg-transparent">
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
            onClick={() => void handleSubmit()}
            disabled={loading || !tagInput.trim()}
          >
            {loading ? "处理中..." : "确认"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
