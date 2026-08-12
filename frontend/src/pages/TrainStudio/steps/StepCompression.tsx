import { Input } from "@/components/ui/input";
import { M3Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { StepField, StepHeader } from "../ui";
import type { TrainStudioFormState } from "../trainStudioState";
import type { TrainStudioStore } from "../useTrainStudio";

function CompressionCard({
  title,
  description,
  checked,
  onToggle,
  children,
}: {
  title: string;
  description: string;
  checked: boolean;
  onToggle: (checked: boolean) => void;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-4 rounded-xl border p-4 transition-colors",
        checked
          ? "border-primary bg-primary/5"
          : "border-[var(--outline-variant)] bg-[var(--surface-container)]",
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-sm font-medium text-foreground">{title}</span>
          <span className="text-sm text-muted-foreground">{description}</span>
        </div>
        <label className="flex shrink-0 cursor-pointer items-center gap-2">
          <span className="text-sm font-medium text-foreground">
            {checked ? "启用" : "关闭"}
          </span>
          <input
            type="checkbox"
            checked={checked}
            onChange={(e) => onToggle(e.target.checked)}
            className="size-4 accent-[var(--primary)]"
          />
        </label>
      </div>
      {checked ? <div className="flex flex-col gap-3">{children}</div> : null}
    </div>
  );
}

export function StepCompression({ store }: { store: TrainStudioStore }) {
  const { t, form, update } = store;
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <StepHeader title={t("compression")} />
      <div className="flex flex-col gap-3">
        <CompressionCard
          title={t("distill")}
          description="使用教师模型指导学生模型训练"
          checked={form.distillEnabled}
          onToggle={(checked) => update({ distillEnabled: checked })}
        >
          <StepField label="教师模型">
            <Input
              value={form.distillTeacher}
              onChange={(event) => update({ distillTeacher: event.target.value })}
            />
          </StepField>
        </CompressionCard>

        <CompressionCard
          title={t("prune")}
          description="剪除冗余权重，减小模型体积"
          checked={form.pruneEnabled}
          onToggle={(checked) => update({ pruneEnabled: checked })}
        >
          <StepField label="剪枝方法">
            <M3Select
              className="w-full"
              value={form.pruneMethod}
              onValueChange={(v) =>
                update({ pruneMethod: v as TrainStudioFormState["pruneMethod"] })
              }
              options={[
                { value: "magnitude", label: "magnitude" },
                { value: "structured", label: "structured" },
                { value: "unstructured", label: "unstructured" },
                { value: "bn_channel", label: "bn_channel" },
              ]}
            />
          </StepField>
          <StepField label="剪枝比例">
            <Input
              type="number"
              min={0}
              max={0.95}
              step={0.05}
              value={form.pruneRatio}
              onChange={(event) => update({ pruneRatio: Number(event.target.value) })}
            />
          </StepField>
        </CompressionCard>

        <CompressionCard
          title={t("quantize")}
          description="低精度量化，提升推理速度"
          checked={form.quantizeEnabled}
          onToggle={(checked) => update({ quantizeEnabled: checked })}
        >
          <StepField label="量化方法">
            <M3Select
              className="w-full"
              value={form.quantizeMethod}
              onValueChange={(v) =>
                update({ quantizeMethod: v as TrainStudioFormState["quantizeMethod"] })
              }
              options={[
                { value: "fp16", label: "fp16" },
                { value: "int8_ptq", label: "int8_ptq" },
                { value: "int8_qat", label: "int8_qat" },
              ]}
            />
          </StepField>
          <StepField label="量化后端">
            <M3Select
              className="w-full"
              value={form.quantizeBackend}
              onValueChange={(v) =>
                update({ quantizeBackend: v as TrainStudioFormState["quantizeBackend"] })
              }
              options={[
                { value: "torch", label: "torch" },
                { value: "onnxruntime", label: "onnxruntime" },
                { value: "tensorrt", label: "tensorrt" },
                { value: "ascend", label: "ascend" },
              ]}
            />
          </StepField>
        </CompressionCard>
      </div>
    </div>
  );
}
