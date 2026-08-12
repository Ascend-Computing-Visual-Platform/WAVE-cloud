import { Input } from "@/components/ui/input";
import { M3Select } from "@/components/ui/select";
import { IS_WAVE_CLIENT } from "@/brand";
import { cn } from "@/lib/utils";
import type {
  ComputeChip,
  ComputeMarketProvider,
  ComputeProviderName,
} from "@/types/taskSpec";
import {
  AUTODL_IMAGE_ENVIRONMENTS,
  COMPUTE_CHIPS,
  COMPUTE_MARKET_PROVIDER_LABELS,
  COMPUTE_MARKET_PROVIDERS,
  computeChipLabel,
  PROVIDERS,
  PROVIDER_LABELS,
} from "../trainStudioState";
import { StepField, StepHeader } from "../ui";
import type { TrainStudioStore } from "../useTrainStudio";

export function StepCompute({ store }: { store: TrainStudioStore }) {
  const { t, form, update, computeSkus, trainingAgentStatus, sshStatus } = store;

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <StepHeader title={t("computeAndExport")} />

      {IS_WAVE_CLIENT ? (
        <div className="rounded-md border border-primary/30 bg-primary/5 p-4 text-sm">
          <div className="font-semibold text-foreground">
            <i className="fa-solid fa-shield-halved mr-2 text-primary" aria-hidden />
            WAVE Client 本机算力
          </div>
          <p className="mt-2 text-muted-foreground">
            训练、推理和测试仅在本机执行，不提供云算力入口，数据与模型保存在本地目录。
          </p>
          <div
            className={cn(
              "mt-3 text-xs",
              trainingAgentStatus?.online
                ? "text-green-600 dark:text-green-400"
                : "text-destructive",
            )}
          >
            {trainingAgentStatus?.online
              ? `${t("localAgentReady")}${trainingAgentStatus.runner_id ? ` · ${trainingAgentStatus.runner_id}` : ""}`
              : t("localAgentOffline")}
          </div>
        </div>
      ) : (
        <>
          <StepField label={t("marketProvider")}>
            <M3Select
              className="w-full"
              value={form.marketProvider}
              onValueChange={(v) => update({ marketProvider: v as ComputeMarketProvider })}
              options={COMPUTE_MARKET_PROVIDERS.map((provider) => ({
                value: provider,
                label: COMPUTE_MARKET_PROVIDER_LABELS[provider],
              }))}
            />
          </StepField>

          <StepField label={t("computeChip")}>
            <M3Select
              className="w-full"
              value={form.computeChip}
              onValueChange={(v) => update({ computeChip: v as ComputeChip })}
              options={COMPUTE_CHIPS.map((chip) => {
                const sku = computeSkus.find(
                  (item) => item.provider === form.marketProvider && item.chip === chip,
                );
                const unavailable = computeSkus.length > 0 && (!sku || sku.available_count <= 0);
                return {
                  value: chip,
                  label: `${computeChipLabel(form.marketProvider, chip)}${unavailable ? t("unavailableSkuSuffix") : ""}`,
                  disabled: unavailable,
                };
              })}
            />
          </StepField>

          <StepField label={t("runtimeImage")}>
            <M3Select
              className="w-full"
              value={form.runtimeImageId}
              onValueChange={(v) => {
                const image = AUTODL_IMAGE_ENVIRONMENTS.find((item) => item.id === v);
                update({ runtimeImageId: v, runtimeImageLabel: image?.label ?? "" });
              }}
              options={AUTODL_IMAGE_ENVIRONMENTS.map((image) => ({
                value: image.id,
                label: image.label,
              }))}
            />
          </StepField>

          <StepField label={t("customRuntimeImage")}>
            <Input
              disabled={form.runtimeImageId !== "custom"}
              placeholder="image-xxxxxxxxxx"
              value={form.customRuntimeImageId}
              onChange={(event) => update({ customRuntimeImageId: event.target.value })}
            />
          </StepField>

          <StepField label={t("provider")}>
            <M3Select
              className="w-full"
              value={form.provider}
              onValueChange={(v) => update({ provider: v as ComputeProviderName })}
              options={PROVIDERS.map((provider) => ({
                value: provider,
                label: PROVIDER_LABELS[provider],
              }))}
            />
            {form.provider === "local_gpu_agent" ? (
              <div
                className={cn(
                  "mt-1 text-xs",
                  trainingAgentStatus?.online
                    ? "text-green-600 dark:text-green-400"
                    : "text-destructive",
                )}
              >
                {trainingAgentStatus?.online
                  ? `${t("localAgentReady")}${trainingAgentStatus.runner_id ? ` · ${trainingAgentStatus.runner_id}` : ""}`
                  : t("localAgentOffline")}
                {sshStatus ? (
                  <span className="ml-2 text-muted-foreground">
                    {sshStatus.ssh?.connected ? "SSH 已连接" : "SSH 未连接"}
                    {sshStatus.docker?.available ? " · Docker 可用" : " · Docker 不可用"}
                  </span>
                ) : null}
              </div>
            ) : null}
          </StepField>

          <StepField label={t("profileId")}>
            <Input
              value={form.profileId}
              onChange={(event) => update({ profileId: event.target.value })}
            />
          </StepField>

          <StepField label={t("maxBudget")}>
            <Input
              type="number"
              value={form.maxBudget}
              onChange={(event) =>
                update({ maxBudget: event.target.value === "" ? "" : Number(event.target.value) })
              }
            />
          </StepField>

          <StepField label={t("maxHours")}>
            <Input
              type="number"
              value={form.maxHours}
              onChange={(event) =>
                update({ maxHours: event.target.value === "" ? "" : Number(event.target.value) })
              }
            />
          </StepField>
        </>
      )}
    </div>
  );
}
