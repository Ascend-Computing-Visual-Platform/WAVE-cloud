import {
  CheckCircle2,
  CircleAlert,
  CircleHelp,
  Copy,
  ExternalLink,
  KeyRound,
  RefreshCw,
  Terminal,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { M3Select } from "@/components/ui/select";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { IS_WAVE_CLIENT } from "@/brand";
import { cn } from "@/lib/utils";
import type {
  ComputeChip,
  ComputeMarketProvider,
} from "@/types/taskSpec";
import {
  AUTODL_IMAGE_ENVIRONMENTS,
  COMPUTE_CHIPS,
  COMPUTE_MARKET_PROVIDER_LABELS,
  COMPUTE_MARKET_PROVIDERS,
  computeChipLabel,
} from "../trainStudioState";
import { StepField, StepHeader } from "../ui";
import { formatMilliCny } from "../utils";
import type { TrainStudioStore } from "../useTrainStudio";

function LocalCheckRow({
  label,
  value,
  detail,
}: {
  label: string;
  value: boolean | null;
  detail?: string;
}) {
  const Icon = value === true ? CheckCircle2 : value === false ? CircleAlert : CircleHelp;
  return (
    <div className="flex min-w-0 items-start gap-2">
      <Icon
        className={cn(
          "mt-0.5 size-4 shrink-0",
          value === true
            ? "text-green-600 dark:text-green-400"
            : value === false
              ? "text-destructive"
              : "text-muted-foreground",
        )}
        aria-hidden
      />
      <div className="min-w-0">
        <div className="text-sm text-foreground">{label}</div>
        {detail ? <div className="break-words text-xs text-muted-foreground">{detail}</div> : null}
      </div>
    </div>
  );
}

export function StepCompute({ store }: { store: TrainStudioStore }) {
  const {
    t,
    form,
    update,
    setTrainingExecutionMode,
    computeSkus,
    trainingAgentStatus,
    refreshTrainingAgentStatus,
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
  const selectedComputeSku = computeSkus.find(
    (item) =>
      item.provider === form.marketProvider && item.chip === form.computeChip,
  );
  const localCapabilities = trainingAgentStatus?.capabilities ?? null;
  const isWindows =
    typeof navigator !== "undefined" && navigator.userAgent.toLowerCase().includes("windows");
  const localCheckCommand = isWindows
    ? ".\\backend\\.venv\\Scripts\\python.exe backend\\scripts\\run_training_agent.py --check"
    : "backend/.venv/bin/python backend/scripts/run_training_agent.py --check";
  const localStartCommand = isWindows
    ? ".\\backend\\.venv\\Scripts\\python.exe backend\\scripts\\run_training_agent.py"
    : "backend/.venv/bin/python backend/scripts/run_training_agent.py";

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <StepHeader title={t("computeAndExport")} />

      <StepField label={t("trainingMode")}>
        <SegmentedControl
          value={form.executionMode}
          onChange={setTrainingExecutionMode}
          items={[
            {
              value: "local",
              label: t("localTraining"),
              ariaLabel: t("localTraining"),
            },
            {
              value: "cloud",
              label: t("cloudTraining"),
              ariaLabel: t("cloudTraining"),
              disabled: IS_WAVE_CLIENT,
            },
          ]}
        />
      </StepField>

      {IS_WAVE_CLIENT || form.executionMode === "local" ? (
        <div className="rounded-md border border-[var(--outline-variant)] bg-[var(--surface-container-low)] p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="font-semibold text-foreground">
                <i className="fa-solid fa-microchip mr-2 text-primary" aria-hidden />
                {t("localTraining")}
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                {t("localTrainingDescription")}
              </p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              type="button"
              onClick={() => void refreshTrainingAgentStatus()}
              disabled={busy === "refresh-training-agent"}
            >
              <RefreshCw
                className={cn("size-4", busy === "refresh-training-agent" && "animate-spin")}
              />
              {t("refreshLocalAgent")}
            </Button>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <LocalCheckRow
              label={t("localAgentAuthCheck")}
              value={trainingAgentStatus ? trainingAgentStatus.configured : null}
            />
            <LocalCheckRow
              label={t("localAgentConnectionCheck")}
              value={trainingAgentStatus ? trainingAgentStatus.online : null}
              detail={
                trainingAgentStatus?.runner_id
                  ? `${trainingAgentStatus.runner_id} · ${t("lastHeartbeat", { seconds: trainingAgentStatus.age_seconds ?? 0 })}`
                  : undefined
              }
            />
            <LocalCheckRow
              label={t("localPythonCheck")}
              value={localCapabilities ? localCapabilities.training_python_ready : null}
              detail={
                localCapabilities
                  ? `${localCapabilities.python_executable} · Python ${localCapabilities.python_version}`
                  : t("waitingForAgentReport")
              }
            />
            <LocalCheckRow
              label={t("localGpuCheck")}
              value={localCapabilities ? localCapabilities.gpu_available : null}
              detail={
                localCapabilities?.gpu_name
                  ? `${localCapabilities.gpu_name} · ${Math.round((localCapabilities.gpu_memory_mb ?? 0) / 1024)} GB · Driver ${localCapabilities.driver_version ?? "--"}`
                  : t("waitingForAgentReport")
              }
            />
            <LocalCheckRow
              label={t("localCudaCheck")}
              value={localCapabilities ? localCapabilities.cuda_available : null}
              detail={localCapabilities?.cuda_version ? `CUDA ${localCapabilities.cuda_version}` : undefined}
            />
          </div>

          {localCapabilities?.issues.length ? (
            <div className="mt-4 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2">
              <div className="text-sm font-medium text-destructive">{t("localAgentIssues")}</div>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-xs text-destructive">
                {localCapabilities.issues.map((issue) => (
                  <li key={issue}>{issue}</li>
                ))}
              </ul>
            </div>
          ) : null}

          <details className="mt-4 border-t border-[var(--outline-variant)] pt-3">
            <summary className="cursor-pointer text-sm font-medium text-primary">
              {t("localAgentSetup")}
            </summary>
            <div className="mt-3 space-y-3 text-sm text-muted-foreground">
              <p>{t("localAgentSetupEnvironment")}</p>
              {[
                { label: t("localAgentSelfCheck"), command: localCheckCommand },
                { label: t("localAgentStart"), command: localStartCommand },
              ].map((item) => (
                <div key={item.label}>
                  <div className="mb-1 flex items-center gap-2 text-xs font-medium text-foreground">
                    <Terminal className="size-4" />
                    {item.label}
                  </div>
                  <div className="flex min-w-0 items-center gap-2 rounded-md bg-[var(--surface-container-high)] p-2">
                    <code className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap text-xs">
                      {item.command}
                    </code>
                    <Button
                      variant="ghost"
                      size="icon"
                      type="button"
                      title={t("copyCommand")}
                      onClick={() => void navigator.clipboard.writeText(item.command)}
                    >
                      <Copy className="size-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </details>

          <div className="mt-3 text-xs text-muted-foreground">
            {trainingAgentStatus?.online && localCapabilities?.ready !== false
              ? t("localAgentReady")
              : t("localAgentOffline")}
          </div>
        </div>
      ) : (
        <>
          <div className="rounded-md border border-primary/30 bg-primary/5 p-4 text-sm text-muted-foreground">
            {t("cloudTrainingDescription")}
          </div>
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
            {selectedComputeSku?.available_count === 0 ? (
              <div className="mt-1 text-xs text-destructive">
                {selectedComputeSku.notes.at(-1)}
              </div>
            ) : null}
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
