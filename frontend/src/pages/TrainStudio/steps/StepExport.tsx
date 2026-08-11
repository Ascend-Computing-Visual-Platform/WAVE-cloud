import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import { EXPORT_LABELS } from "../trainStudioState";
import { StepHeader } from "../ui";
import type { TrainStudioStore } from "../useTrainStudio";

export function StepExport({ store }: { store: TrainStudioStore }) {
  const { t, form, exportFormats, toggleExport, update } = store;
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <StepHeader title={t("stepExport")} />
      <div className="flex flex-col gap-3">
        {exportFormats.map((format) => {
          const active = form.exportFormats.includes(format);
          return (
            <label
              key={format}
              className={cn(
                "flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-sm transition-colors",
                active
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-[var(--outline-variant)] bg-[var(--surface-container)] hover:border-white/[0.12]",
              )}
            >
              <Checkbox
                checked={active}
                onCheckedChange={() => toggleExport(format)}
              />
              <span className="font-medium text-foreground">{EXPORT_LABELS[format]}</span>
            </label>
          );
        })}
        <label
          htmlFor="benchmark-checkbox"
          className={cn(
            "flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-sm transition-colors",
            form.benchmark
              ? "border-primary bg-primary/10 text-primary"
              : "border-[var(--outline-variant)] bg-[var(--surface-container)] hover:border-white/[0.12]",
          )}
        >
          <Checkbox
            id="benchmark-checkbox"
            checked={form.benchmark}
            onCheckedChange={(checked) => update({ benchmark: checked === true })}
          />
          <span className="font-medium text-foreground">Benchmark</span>
        </label>
      </div>
    </div>
  );
}
