import type { ComputeProviderStatus, ComputeMarketProvider, DatasetStructureCheck, TaskType } from "@/types/taskSpec";

export function renderProviderReadiness(
  status: ComputeProviderStatus | null,
  provider: ComputeMarketProvider,
  t: (key: string) => string,
) {
  if (!status) return `${t("providerReadiness")}: --`;
  const readiness = status.providers[provider];
  if (!readiness) return `${t("providerReadiness")}: --`;
  const state = readiness.configured ? t("providerReady") : t("providerMissing");
  return `${t("providerReadiness")}: ${readiness.label} / ${state}`;
}

export function renderDatasetCheck(
  check: DatasetStructureCheck | null,
  taskType: TaskType,
  t: (key: string) => string,
) {
  if (!check) {
    return (
      <div className="flex items-center gap-3 rounded-md border border-dashed border-[var(--outline-variant)] p-3 text-sm text-muted-foreground">
        <i className="fa-solid fa-list-check text-lg opacity-50" />
        <span>
          {taskType === "classify"
            ? "选择 ImageFolder 目录：类别文件夹内放图片（可选 train/val 分目录）"
            : t("yoloCheckHint")}
        </span>
      </div>
    );
  }
  return (
    <div className="space-y-2">
      <div className={check.valid ? "font-semibold text-emerald-600" : "font-semibold text-destructive"}>
        {check.valid ? t("yoloCheck.valid") : t("yoloCheck.invalid")}
      </div>
      <div className="text-xs text-muted-foreground">{check.root}</div>
      {check.class_count ? (
        <div className="text-xs">
          {check.class_count} classes: {check.classes.join(", ")}
        </div>
      ) : null}
      {check.splits.map((split) => (
        <div key={split.name} className="text-xs">
          {split.name}: {split.image_count} images
          {split.class_count ? ` / ${split.class_count} classes` : ""}
        </div>
      ))}
      {[...check.errors, ...check.warnings].map((line) => (
        <div key={line} className="text-xs text-muted-foreground">
          {line}
        </div>
      ))}
    </div>
  );
}
