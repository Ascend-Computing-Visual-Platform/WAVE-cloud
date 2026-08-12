import type { TaskType } from "@/types/taskSpec";
import { TASK_LABELS } from "../trainStudioState";
import { cn } from "@/lib/utils";
import { StepHeader } from "../ui";
import type { TrainStudioStore } from "../useTrainStudio";

const TASK_ORDER: TaskType[] = ["classify", "detect", "track", "segment"];

const TASK_ICONS: Record<TaskType, string> = {
  classify: "fa-solid fa-tags",
  detect: "fa-solid fa-crosshairs",
  track: "fa-solid fa-location-crosshairs",
  segment: "fa-solid fa-shapes",
};

export function StepTaskType({ store }: { store: TrainStudioStore }) {
  const { t, templates, form, selectTask } = store;
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <StepHeader title={t("taskType")} />
      <div className="flex flex-col gap-3">
        {TASK_ORDER.map((taskType) => {
          const active = taskType === form.taskType;
          return (
            <button
              key={taskType}
              type="button"
              className={cn(
                "flex w-full flex-row items-start gap-3 rounded-xl border px-4 py-4 text-left transition-colors",
                active
                  ? "border-primary bg-primary/10"
                  : "border-[var(--outline-variant)] bg-[var(--surface-container)] hover:border-white/[0.12]",
              )}
              onClick={() => selectTask(taskType)}
            >
              <div
                className={cn(
                  "flex size-10 shrink-0 items-center justify-center rounded-full",
                  active ? "bg-primary/15 text-primary" : "bg-[var(--surface-container-high)] text-muted-foreground",
                )}
              >
                <i className={TASK_ICONS[taskType]} aria-hidden />
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="text-sm font-medium text-foreground">
                  {TASK_LABELS[taskType]}
                </span>
                <span className="text-sm text-muted-foreground">
                  {templates.find((item) => item.task_type === taskType)?.description ?? "-"}
                </span>
              </div>
              {active ? (
                <i className="fa-solid fa-circle-check text-primary" aria-hidden />
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
