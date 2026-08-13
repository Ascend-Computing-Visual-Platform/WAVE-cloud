import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  M3DialogBody,
  M3DialogFooter,
  M3DialogFrame,
  M3DialogHeader,
} from "@/components/dialogs/M3DialogShell";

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
  const { t: tc } = useTranslation("common");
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
    <M3DialogFrame open={open} onOpenChange={onOpenChange} maxWidthClass="sm:max-w-md">
      <M3DialogHeader
        title="添加标签与元数据"
        icon="far fa-tags"
        onClose={() => onOpenChange(false)}
        closeLabel={tc("close")}
      />

      <M3DialogBody>
        <div className="flex flex-col gap-4">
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
            aria-label={`为选中的 ${selectedCount} 张图片输入标签`}
          />
        </div>
      </M3DialogBody>

      <M3DialogFooter
        cancelLabel={tc("cancel")}
        confirmLabel={loading ? "处理中..." : "确认"}
        onCancel={() => onOpenChange(false)}
        onConfirm={() => void handleSubmit()}
        confirmDisabled={loading || !tagInput.trim()}
        confirmVariant="default"
      />
    </M3DialogFrame>
  );
}
