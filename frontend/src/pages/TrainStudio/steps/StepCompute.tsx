import { ExternalLink, KeyRound, RefreshCw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { formatMilliCny } from "../utils";
import type { TrainStudioStore } from "../useTrainStudio";

export function StepCompute({ store }: { store: TrainStudioStore }) {
  const {
    t,
    form,
    update,
    computeSkus,
    trainingAgentStatus,
    sshStatus,
    busy,
    huaweiWallet,
    huaweiWalletError,
    refreshHuaweiWallet,
    huaweiCredential,
    huaweiCredentialOpen,
    setHuaweiCredentialOpen,
    huaweiAccessKey,
    setHuaweiAccessKey,
    huaweiSecretKey,
    setHuaweiSecretKey,
    saveHuaweiCredentials,
    deleteHuaweiCredentials,
  } = store;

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

          {form.marketProvider === "huawei_cloud" ? (
            <div className="flex flex-col gap-3 rounded-md border border-[var(--outline-variant)] p-4">
              <div className="text-sm font-medium text-foreground">
                {t("huaweiRealBalance")} {huaweiWallet
                  ? formatMilliCny(huaweiWallet.cash_balance_milli_cny)
                  : "--"}
              </div>
              {huaweiWallet ? (
                <div className="text-xs text-muted-foreground">
                  {t("huaweiBalanceBreakdown", {
                    cash: formatMilliCny(huaweiWallet.cash_balance_milli_cny),
                    bonus: formatMilliCny(huaweiWallet.bonus_balance_milli_cny),
                    credit: formatMilliCny(huaweiWallet.credit_limit_milli_cny),
                    deposit: formatMilliCny(huaweiWallet.deposit_balance_milli_cny),
                  })}
                </div>
              ) : null}
              <div className="text-xs text-muted-foreground">
                {t("huaweiBalanceSourceNote")}
              </div>
              <div className="text-xs text-muted-foreground">
                {huaweiCredential?.configured
                  ? t("huaweiCredentialConfigured", {
                      hint: huaweiCredential.access_key_hint ?? t("serverManaged"),
                    })
                  : t("huaweiCredentialNotConfigured")}
              </div>
              {huaweiWalletError ? (
                <div className="text-xs text-destructive">{huaweiWalletError}</div>
              ) : null}
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  type="button"
                  onClick={() => void refreshHuaweiWallet()}
                  disabled={busy === "refresh-huawei-wallet"}
                >
                  <RefreshCw className="size-4" />
                  {busy === "refresh-huawei-wallet"
                    ? t("refreshingBalance")
                    : t("refreshBalance")}
                </Button>
                <Button
                  variant="secondary"
                  type="button"
                  onClick={() => setHuaweiCredentialOpen(true)}
                >
                  <KeyRound className="size-4" />
                  {t("configureHuaweiCredential")}
                </Button>
                <Button variant="secondary" type="button" asChild>
                  <a
                    href="https://console.huaweicloud.com/modelarts/"
                    target="_blank"
                    rel="noreferrer"
                  >
                    <ExternalLink className="size-4" />
                    {t("openCloudConsole")}
                  </a>
                </Button>
              </div>
            </div>
          ) : null}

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

          <Dialog open={huaweiCredentialOpen} onOpenChange={setHuaweiCredentialOpen}>
            <DialogContent className="max-w-lg">
              <DialogHeader>
                <DialogTitle>{t("huaweiCredentialTitle")}</DialogTitle>
              </DialogHeader>
              <div className="space-y-4">
                <p className="text-sm text-muted-foreground">
                  {t("huaweiCredentialSecurityNote")}
                </p>
                {huaweiCredential && !huaweiCredential.encryption_ready ? (
                  <div className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
                    {t("huaweiCredentialEncryptionMissing")}
                  </div>
                ) : null}
                <StepField label="HW_AK">
                  <Input
                    type="password"
                    autoComplete="off"
                    value={huaweiAccessKey}
                    onChange={(event) => setHuaweiAccessKey(event.target.value)}
                    placeholder={huaweiCredential?.access_key_hint ?? "Access Key ID"}
                  />
                </StepField>
                <StepField label="HW_SK">
                  <Input
                    type="password"
                    autoComplete="new-password"
                    value={huaweiSecretKey}
                    onChange={(event) => setHuaweiSecretKey(event.target.value)}
                    placeholder="Secret Access Key"
                  />
                </StepField>
                <div className="flex flex-wrap justify-end gap-2">
                  {huaweiCredential?.source === "user" ? (
                    <Button
                      variant="destructive"
                      type="button"
                      onClick={() => void deleteHuaweiCredentials()}
                      disabled={busy === "delete-huawei-credentials"}
                    >
                      <Trash2 className="size-4" />
                      {t("deleteHuaweiCredential")}
                    </Button>
                  ) : null}
                  <Button
                    variant="secondary"
                    type="button"
                    onClick={() => setHuaweiCredentialOpen(false)}
                  >
                    {t("cancel")}
                  </Button>
                  <Button
                    type="button"
                    onClick={() => void saveHuaweiCredentials()}
                    disabled={
                      busy === "save-huawei-credentials" ||
                      !huaweiAccessKey.trim() ||
                      !huaweiSecretKey.trim() ||
                      huaweiCredential?.encryption_ready === false
                    }
                  >
                    <KeyRound className="size-4" />
                    {busy === "save-huawei-credentials"
                      ? t("savingHuaweiCredential")
                      : t("saveHuaweiCredential")}
                  </Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        </>
      )}
    </div>
  );
}
