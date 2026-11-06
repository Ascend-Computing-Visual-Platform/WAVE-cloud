import type { ReactNode } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  COMPUTE_MARKET_PROVIDER_LABELS,
  computeChipLabel,
} from "../trainStudioState";
import { formatCny } from "../utils";
import { artifactClass, EmptyLine, StepField, StepHeader } from "../ui";
import { SavedConfigsPanel } from "../panels/SavedConfigsPanel";
import type { TrainStudioStore } from "../useTrainStudio";

const TERMINAL_JOB_STATUSES = new Set(["succeeded", "failed", "stopped"]);

function ReviewSection({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-base font-semibold text-foreground">{title}</h3>
        {action}
      </div>
      {children}
    </div>
  );
}

export function StepReview({ store }: { store: TrainStudioStore }) {
  const {
    t,
    form,
    busy,
    computeQuote,
    computeSession,
    computeTraining,
    isRealCloudSession,
    canPowerOffRealSession,
    canReleaseRealSession,
    lifecycleBusy,
    powerOffRealComputeSession,
    releaseRealComputeSession,
    downloadComputeArtifact,
    createdJob,
    pollingActive,
    pollingMeta,
    pipeline,
    dryRun,
  } = store;

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-8">
      <StepHeader title={t("stepReview")} />

      <StepField label={t("experimentId")}>
        <Input
          value={form.experimentId}
          maxLength={128}
          placeholder={t("experimentIdPlaceholder")}
          onChange={(event) => store.update({ experimentId: event.target.value })}
        />
        <p className="text-xs text-muted-foreground">{t("experimentIdHint")}</p>
      </StepField>

      <SavedConfigsPanel store={store} mode="save" />

      <div className="rounded-md border border-[var(--outline-variant)] p-3 text-sm">
        <div className="grid grid-cols-2 gap-2 text-muted-foreground">
          <span>{t("trainingMode")}</span>
          <span className="text-foreground">
            {form.executionMode === "local" ? t("localTraining") : t("cloudTraining")}
          </span>
          {form.executionMode === "local" ? (
            <>
              <span>{t("executionTarget")}</span>
              <span className="text-foreground">{t("localGpuAgent")}</span>
            </>
          ) : (
            <>
              <span>{t("marketProvider")}</span>
              <span className="text-foreground">
                {COMPUTE_MARKET_PROVIDER_LABELS[form.marketProvider]}
              </span>
              <span>{t("computeChip")}</span>
              <span className="text-foreground">
                {computeChipLabel(form.marketProvider, form.computeChip)}
              </span>
            </>
          )}
        </div>
      </div>

      {form.executionMode === "cloud" ? (
      <ReviewSection title={t("computeQuotePanel")}>
        {computeQuote ? (
          <div className="flex flex-col gap-3 text-sm">
            {computeQuote.selected_sku ? (
              <div className="rounded-md border border-[var(--outline-variant)] p-3">
                <div className="font-semibold">
                  {computeQuote.selected_sku.provider_label} /{" "}
                  {computeChipLabel(
                    computeQuote.selected_sku.provider,
                    computeQuote.selected_sku.chip,
                  )}
                </div>
                <div className="mt-1 text-xs text-muted-foreground">
                  {computeQuote.selected_sku.gpu_memory_gb}GB VRAM / {computeQuote.selected_sku.cpu_cores} CPU / {computeQuote.selected_sku.memory_gb}GB RAM
                </div>
                <div className="mt-2 text-sm">
                  {t("hourlyPrice")}: {formatCny(computeQuote.selected_sku.price_cents_per_hour)} / h
                </div>
                <div className="text-sm">
                  {t("estimatedCost")}: {formatCny(computeQuote.estimated_cost_cents)}
                </div>
                <div className="mt-2 rounded-md bg-[var(--surface-container-high)] px-3 py-2 text-xs text-muted-foreground">
                  {computeQuote.selected_sku.region} / {computeQuote.selected_sku.image}
                </div>
              </div>
            ) : (
              <EmptyLine text={t("noAvailableSku")} />
            )}

            <div className="rounded-md border border-[var(--outline-variant)] p-3 text-xs">
              <div className="font-semibold text-sm">{t("runtimePlan")}</div>
              <div className="mt-2 grid grid-cols-2 gap-2 text-muted-foreground">
                <span>{t("minVram")}</span>
                <span className="text-foreground">{computeQuote.runtime_plan.min_vram_gb}GB</span>
                <span>CPU / RAM</span>
                <span className="text-foreground">
                  {computeQuote.runtime_plan.cpu_cores} / {computeQuote.runtime_plan.memory_gb}GB
                </span>
                <span>{t("disk")}</span>
                <span className="text-foreground">
                  {computeQuote.runtime_plan.system_disk_gb}GB + {computeQuote.runtime_plan.data_disk_gb}GB
                </span>
              </div>
              <ul className="mt-2 list-disc space-y-1 pl-4 text-muted-foreground">
                {computeQuote.runtime_plan.reason.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </div>

            {computeQuote.alternatives.length ? (
              <div className="space-y-1 text-xs text-muted-foreground">
                <div className="font-medium text-foreground">{t("alternatives")}</div>
                {computeQuote.alternatives.slice(0, 3).map((sku) => (
                  <div key={sku.id}>
                    {sku.provider_label} / {computeChipLabel(sku.provider, sku.chip)} /{" "}
                    {formatCny(sku.price_cents_per_hour)}/h
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ) : (
          <EmptyLine text={t("noComputeQuote")} />
        )}
      </ReviewSection>
      ) : null}

      {computeSession ? (
        <ReviewSection title={t("computeSessionPanel")}>
          <div className="flex flex-col gap-2 text-sm">
            <div className="font-semibold">{computeSession.instance_id}</div>
            <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground">
              <span>ID</span>
              <span className="break-all text-foreground">{computeSession.id}</span>
              <span>{t("jobStatus")}</span>
              <span className="text-foreground">{computeSession.status}</span>
              <span>{t("estimatedCost")}</span>
              <span className="text-foreground">{formatCny(computeSession.estimated_hold_cents)}</span>
            </div>
            <div className="rounded-md bg-[var(--surface-container-high)] px-3 py-2 text-xs text-muted-foreground">
              {t("computeSessionNote")}
            </div>
            {isRealCloudSession ? (
              <div className="flex flex-wrap gap-2 pt-1">
                <Button
                  type="button"
                  variant="secondary"
                  size="default"
                  onClick={() => void powerOffRealComputeSession()}
                  disabled={!canPowerOffRealSession || lifecycleBusy}
                  aria-label={t("powerOffRealCompute")}
                  title={t("powerOffRealCompute")}
                >
                  <i className="fa-solid fa-power-off" aria-hidden="true" />
                  {busy === "power-off-compute"
                    ? t("poweringOffRealCompute")
                    : t("powerOffRealCompute")}
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  size="default"
                  onClick={() => void releaseRealComputeSession()}
                  disabled={!canReleaseRealSession || lifecycleBusy}
                  aria-label={t("releaseRealCompute")}
                  title={
                    canReleaseRealSession
                      ? t("releaseRealCompute")
                      : t("releaseRequiresStopped")
                  }
                >
                  <i className="fa-solid fa-trash-can" aria-hidden="true" />
                  {busy === "release-compute"
                    ? t("releasingRealCompute")
                    : t("releaseRealCompute")}
                </Button>
              </div>
            ) : null}
            {computeTraining ? (
              <div className="flex flex-col gap-2 rounded-md border border-[var(--outline-variant)] p-3 text-xs">
                <div className="grid grid-cols-2 gap-2 text-muted-foreground">
                  <span>{t("trainingStage")}</span>
                  <span className="text-foreground">{computeTraining.stage ?? "--"}</span>
                  <span>{t("progress")}</span>
                  <span className="text-foreground">{computeTraining.message ?? "--"}</span>
                </div>
                {computeTraining.logTail ? (
                  <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded-md bg-[var(--surface-container-highest)] p-3 text-[11px] text-foreground">
                    {computeTraining.logTail}
                  </pre>
                ) : null}
                {computeTraining.artifacts.length ? (
                  <div className="flex flex-wrap gap-1">
                    {computeTraining.artifacts.map((artifact) => (
                      <span
                        key={artifact.path || artifact.name}
                        className={`${artifactClass} inline-flex items-center gap-1`}
                      >
                        <span>{artifact.name || artifact.path}</span>
                        {artifact.path ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            onClick={() =>
                              void downloadComputeArtifact(artifact.path!, artifact.name)
                            }
                            disabled={busy === `download-artifact:${artifact.path}`}
                            aria-label={t("downloadArtifactAria", { name: artifact.name || "" })}
                            title={t("downloadArtifactAria", { name: artifact.name || "" })}
                          >
                            <Download aria-hidden="true" />
                          </Button>
                        ) : null}
                      </span>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        </ReviewSection>
      ) : null}

      {createdJob ? (
        <ReviewSection title={t("createdTrainingJob")}>
          <div className="flex flex-col gap-2 text-sm">
            <div className="font-semibold">{createdJob.name}</div>
            <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground">
              <span>ID</span>
              <span className="break-all text-foreground">{createdJob.id}</span>
              <span>{t("jobStatus")}</span>
              <span className="text-foreground">
                {createdJob.status}
                {pollingActive ? (
                  <span className="ml-1 inline-block size-2 rounded-full bg-amber-400 align-middle" />
                ) : null}
              </span>
              <span>{t("jobMode")}</span>
              <span className="text-foreground">{createdJob.mode}</span>
              {createdJob.remote_job_id ? (
                <>
                  <span>Provider ID</span>
                  <span className="break-all font-mono text-foreground">
                    {createdJob.remote_job_id}
                  </span>
                </>
              ) : null}
              {createdJob.accelerator ? (
                <>
                  <span>Accelerator</span>
                  <span className="text-foreground">{createdJob.accelerator}</span>
                </>
              ) : null}
            </div>
            {pollingActive ? (
              <div className="rounded-md bg-amber-500/10 px-3 py-2 text-xs text-amber-600 dark:text-amber-400">
                {createdJob.mode === "local"
                  ? t("localAgentSyncing")
                  : t("syncingCloudStatus", {
                      defaultValue: `正在同步云状态... (${pollingMeta.remoteStatus || createdJob.status}, ${pollingMeta.syncMode || "polling"})`,
                    })}
              </div>
            ) : createdJob.mode === "local" && createdJob.status === "succeeded" ? (
              <div className="rounded-md bg-emerald-500/10 px-3 py-2 text-xs text-emerald-600 dark:text-emerald-400">
                {t("localJobSucceeded")}
              </div>
            ) : createdJob.mode === "local" && createdJob.status === "failed" ? (
              <div className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
                本机 GPU 训练失败，请查看任务日志。
              </div>
            ) : createdJob.mode === "cloud" && TERMINAL_JOB_STATUSES.has(createdJob.status) ? (
              <div className="rounded-md bg-emerald-500/10 px-3 py-2 text-xs text-emerald-600 dark:text-emerald-400">
                {createdJob.status === "succeeded"
                  ? t("cloudJobSucceeded", { defaultValue: "云作业已完成，状态同步结束。" })
                  : t("cloudJobTerminal", { defaultValue: `云作业已结束: ${createdJob.status}` })}
              </div>
            ) : createdJob.mode === "cloud" ? (
              <div className="rounded-md bg-[var(--surface-container-high)] px-3 py-2 text-xs text-muted-foreground">
                {t("cloudJobQueuedNote", { defaultValue: "云作业已排队，将在下一轮轮询中同步状态。" })}
              </div>
            ) : (
              <div className="rounded-md bg-[var(--surface-container-high)] px-3 py-2 text-xs text-muted-foreground">
                {pollingMeta.syncMode === "simulation"
                  ? t("simulatedJobNote", { defaultValue: "模拟模式 — 任务未在真实云平台运行。设置 WAVE_COMPUTE_PROVIDER_MODE=live 启用真实提交。" })
                  : t("createdJobNextStep")}
              </div>
            )}
            {pollingMeta.pollErrors?.length ? (
              <div className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-950 dark:text-red-300">
                {pollingMeta.pollErrors.join("; ")}
              </div>
            ) : null}
          </div>
        </ReviewSection>
      ) : null}

      <ReviewSection title={t("pipelinePreview")}>
        {pipeline ? (
          <div className="flex flex-col gap-2">
            {pipeline.steps.map((step, index) => (
              <div key={step.id} className="rounded-md border border-[var(--outline-variant)] p-3">
                <div className="flex items-center gap-2">
                  <span className="flex size-6 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
                    {index + 1}
                  </span>
                  <div>
                    <div className="text-sm font-semibold">{step.name}</div>
                    <div className="text-xs text-muted-foreground">{step.type}</div>
                  </div>
                </div>
                {step.artifacts.length ? (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {step.artifacts.map((artifact) => (
                      <span key={`${step.id}-${artifact.name}`} className={artifactClass}>
                        {artifact.name}
                      </span>
                    ))}
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        ) : (
          <EmptyLine text={t("noPipeline")} />
        )}
      </ReviewSection>

      <ReviewSection title={t("dryRunCommand")}>
        {dryRun ? (
          <div className="min-w-0 space-y-3">
            <pre className="max-h-72 max-w-full overflow-x-auto whitespace-pre rounded-md bg-[var(--surface-container-highest)] p-3 text-xs text-foreground">
              {dryRun.commands.join("\n\n")}
            </pre>
            {dryRun.required_profile_fields.length ? (
              <div className="text-xs text-muted-foreground">
                {t("requiredProfile")}: {dryRun.required_profile_fields.join(", ")}
              </div>
            ) : null}
            {dryRun.safety_notes.map((note) => (
              <div key={note} className="rounded-md bg-[var(--surface-container-high)] px-3 py-2 text-xs">
                {note}
              </div>
            ))}
          </div>
        ) : (
          <EmptyLine text={t("noDryRun")} />
        )}
      </ReviewSection>

      <ReviewSection title={t("dockerGuide")}>
        <ol className="list-decimal space-y-2 pl-5 text-sm text-muted-foreground">
          <li>{t("dockerStep1")}</li>
          <li>{t("dockerStep2")}</li>
          <li>{t("dockerStep3")}</li>
        </ol>
        <pre className="mt-3 overflow-x-auto rounded-md bg-[var(--surface-container-high)] p-3 text-xs whitespace-pre">
          docker compose up --build{"\n"}# 前端 http://127.0.0.1:5173{"\n"}# 后端 http://127.0.0.1:5000/health
        </pre>
      </ReviewSection>
    </div>
  );
}
