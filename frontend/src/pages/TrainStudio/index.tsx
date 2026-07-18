import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  createComputeSession,
  createPipelineJob,
  generateDryRun,
  getAutoDLWalletBalance,
  getComputeAccount,
  getComputeProviderStatus,
  getComputeSession,
  grantMockBalance,
  listComputeSkus,
  listTaskTemplates,
  powerOffComputeSession,
  previewPipeline,
  quoteCompute,
  refreshJobStatus,
  releaseComputeSession,
  validateTaskSpec,
  validateYoloDataset,
} from "@/api/trainStudio";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { apiErrorMessage } from "@/api/client";
import type { JobItem } from "@/types/api";
import type {
  AutoDLWalletBalance,
  BillingAccount,
  ComputeChip,
  ComputeMarketProvider,
  ComputeProviderStatus,
  ComputeProviderName,
  ComputeQuote,
  ComputeSession,
  ComputeSku,
  DryRunCommand,
  ExportFormat,
  DatasetFormat,
  PipelinePreview,
  TaskTemplate,
  TaskType,
  YoloDatasetCheck,
} from "@/types/taskSpec";
import { cn } from "@/lib/utils";
import {
  applyTemplate,
  AUTODL_IMAGE_ENVIRONMENTS,
  buildTaskSpec,
  computeChipLabel,
  COMPUTE_CHIPS,
  COMPUTE_MARKET_PROVIDER_LABELS,
  COMPUTE_MARKET_PROVIDERS,
  deleteSavedTrainStudioConfig,
  DEFAULT_LOCAL_DATASET_PATH,
  EXPORT_LABELS,
  loadSavedTrainStudioConfigs,
  loadStoredTrainStudioForm,
  PROVIDER_LABELS,
  PROVIDERS,
  saveNamedTrainStudioConfig,
  saveTrainStudioForm,
  TASK_LABELS,
  type TrainStudioFormState,
} from "./trainStudioState";

const TASK_ORDER: TaskType[] = ["classify", "detect", "track", "segment"];
const EXPORT_ORDER: ExportFormat[] = ["torchscript", "onnx", "tensorrt", "ascend_om"];
const POLL_INTERVAL_MS = 10_000;
const TERMINAL_JOB_STATUSES = new Set(["succeeded", "failed", "stopped"]);

export type TrainStudioVersionOption = {
  id: string;
  label: string;
  imageCount?: number;
  status?: string;
};

export type TrainStudioProjectBinding = {
  projectSlug: string;
  projectName: string;
  datasetId?: string;
  defaultVersionId?: string;
  versions?: TrainStudioVersionOption[];
  versionsLoading?: boolean;
};

export function TrainStudioPanel({
  project,
  embedded = false,
}: {
  project?: TrainStudioProjectBinding;
  embedded?: boolean;
}) {
  const { t } = useTranslation("trainStudio");
  const storageKey = project?.projectSlug
    ? `wave.trainStudio.form.project.${project.projectSlug}`
    : undefined;
  const savedConfigsStorageKey = storageKey ? `${storageKey}.savedConfigs` : undefined;
  const [form, setForm] = useState<TrainStudioFormState>(() => loadStoredTrainStudioForm(storageKey));
  const [savedConfigsUi, setSavedConfigsUi] = useState({
    storageKey: savedConfigsStorageKey,
    configName: "",
    selectedConfigId: "",
  });
  const [templates, setTemplates] = useState<TaskTemplate[]>([]);
  const [loadingTemplates, setLoadingTemplates] = useState(true);
  const [yoloCheck, setYoloCheck] = useState<YoloDatasetCheck | null>(null);
  const [pipeline, setPipeline] = useState<PipelinePreview | null>(null);
  const [dryRun, setDryRun] = useState<DryRunCommand | null>(null);
  const [createdJob, setCreatedJob] = useState<JobItem | null>(null);
  const [computeSkus, setComputeSkus] = useState<ComputeSku[]>([]);
  const [computeAccount, setComputeAccount] = useState<BillingAccount | null>(null);
  const [autodlWallet, setAutoDLWallet] = useState<AutoDLWalletBalance | null>(null);
  const [autodlWalletError, setAutoDLWalletError] = useState<string | null>(null);
  const [computeProviderStatus, setComputeProviderStatus] =
    useState<ComputeProviderStatus | null>(null);
  const [computeQuote, setComputeQuote] = useState<ComputeQuote | null>(null);
  const [computeSession, setComputeSession] = useState<ComputeSession | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);

  // ---- cloud job polling ----
  const [pollingActive, setPollingActive] = useState(false);
  const [pollingMeta, setPollingMeta] = useState<{
    remoteStatus?: string;
    syncMode?: string;
    pollErrors?: string[];
  }>({});
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const jobIdRef = useRef(createdJob?.id);

  // Keep jobIdRef in sync so interval callback never reads stale closure
  useEffect(() => {
    jobIdRef.current = createdJob?.id;
  }, [createdJob?.id]);

  // Manage polling interval lifecycle
  useEffect(() => {
    cleanupPolling();

    const shouldPoll =
      createdJob &&
      createdJob.mode === "cloud" &&
      createdJob.id &&
      !TERMINAL_JOB_STATUSES.has(createdJob.status);

    if (!shouldPoll) {
      return;
    }

    // Seed initial meta before first tick
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPollingMeta({ remoteStatus: createdJob.status, syncMode: "polling" });

    pollRef.current = setInterval(() => {
      const jobId = jobIdRef.current;
      if (!jobId) return;

      void (async () => {
        try {
          const refresh = await refreshJobStatus(jobId);
          setCreatedJob(refresh.job);
          setPollingActive(true);
          setPollingMeta({
            remoteStatus: refresh.remote_status,
            syncMode: refresh.mode,
            pollErrors: refresh.errors?.length ? refresh.errors : undefined,
          });
          if (TERMINAL_JOB_STATUSES.has(refresh.job.status)) {
            cleanupPolling();
          }
        } catch {
          // Keep polling on transient errors
        }
      })();
    }, POLL_INTERVAL_MS);

    return cleanupPolling;

    function cleanupPolling() {
      if (pollRef.current !== null) {
        clearInterval(pollRef.current);
        pollRef.current = null;
      }
      setPollingActive(false);
      setPollingMeta((prev) =>
        prev.remoteStatus ? { remoteStatus: prev.remoteStatus, syncMode: prev.syncMode } : {},
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [createdJob?.id, createdJob?.mode, createdJob?.status]);

  useEffect(() => {
    void (async () => {
      try {
        setTemplates(await listTaskTemplates());
      } catch (err) {
        setError(apiErrorMessage(err));
      } finally {
        setLoadingTemplates(false);
      }
    })();
  }, []);

  useEffect(() => {
    if (form.marketProvider !== "autodl") return;
    void (async () => {
      try {
        setAutoDLWallet(await getAutoDLWalletBalance());
        setAutoDLWalletError(null);
      } catch (err) {
        setAutoDLWallet(null);
        setAutoDLWalletError(apiErrorMessage(err));
      }
    })();
  }, [form.marketProvider]);

  useEffect(() => {
    saveTrainStudioForm(form, storageKey);
  }, [form, storageKey]);

  useEffect(() => {
    void (async () => {
      try {
        const [skus, account] = await Promise.all([
          listComputeSkus(),
          getComputeAccount(),
        ]);
        setComputeSkus(skus);
        setComputeAccount(account);
      } catch (err) {
        setError(apiErrorMessage(err));
      }
    })();
  }, []);

  useEffect(() => {
    void (async () => {
      try {
        setComputeProviderStatus(await getComputeProviderStatus(form.computeChip));
      } catch (err) {
        setError(apiErrorMessage(err));
      }
    })();
  }, [form.computeChip]);

  useEffect(() => {
    const sessionId = computeSession?.id;
    const status = computeSession?.status;
    if (
      !sessionId ||
      !["starting", "running", "stopping", "releasing"].includes(status ?? "")
    ) {
      return;
    }

    let cancelled = false;
    const refresh = async () => {
      try {
        const latest = await getComputeSession(sessionId);
        if (!cancelled) setComputeSession(latest);
      } catch (err) {
        if (!cancelled) setError(apiErrorMessage(err));
      }
    };
    const timer = window.setInterval(() => void refresh(), 3000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [computeSession?.id, computeSession?.status]);

  useEffect(() => {
    if (!project) return;
    const nextDatasetId = project.datasetId?.trim();
    const nextVersionId = project.defaultVersionId?.trim();

    // eslint-disable-next-line react-hooks/set-state-in-effect
    setForm((prev) => {
      const datasetId = nextDatasetId || prev.datasetId || project.projectSlug;
      const datasetVersionId = prev.datasetVersionId || nextVersionId || "";
      if (prev.datasetId === datasetId && prev.datasetVersionId === datasetVersionId) return prev;
      return { ...prev, datasetId, datasetVersionId };
    });
  }, [project]);

  const currentTemplate = useMemo(
    () => templates.find((item) => item.task_type === form.taskType) ?? null,
    [templates, form.taskType],
  );
  const modelOptions = currentTemplate?.recommended_models ?? [];
  const datasetFormats = currentTemplate?.dataset_formats ?? [form.datasetFormat];
  const exportFormats = currentTemplate?.export_formats ?? EXPORT_ORDER;
  const savedConfigs = loadSavedTrainStudioConfigs(savedConfigsStorageKey);
  const activeSavedConfigsUi =
    savedConfigsUi.storageKey === savedConfigsStorageKey
      ? savedConfigsUi
      : { storageKey: savedConfigsStorageKey, configName: "", selectedConfigId: "" };
  const configName = activeSavedConfigsUi.configName;
  const selectedConfigId = savedConfigs.some((item) => item.id === activeSavedConfigsUi.selectedConfigId)
    ? activeSavedConfigsUi.selectedConfigId
    : "";
  const autodlRealTrainingReady =
    computeProviderStatus?.mode === "live" &&
    computeProviderStatus.autodl_real_create_enabled &&
    computeProviderStatus.autodl_project_training_enabled &&
    computeProviderStatus.providers.autodl?.configured === true &&
    (autodlWallet?.available_milli_cny ?? 0) > 0;

  function updateSavedConfigsUi(patch: Partial<typeof activeSavedConfigsUi>) {
    setSavedConfigsUi((prev) => {
      const base =
        prev.storageKey === savedConfigsStorageKey
          ? prev
          : { storageKey: savedConfigsStorageKey, configName: "", selectedConfigId: "" };
      return { ...base, ...patch };
    });
  }

  function update(patch: Partial<TrainStudioFormState>) {
    setForm((prev) => ({ ...prev, ...patch }));
    setCreatedJob(null);
    setComputeQuote(null);
    setComputeSession(null);
    setError(null);
  }

  function updateTrain(patch: Partial<TrainStudioFormState["train"]>) {
    setForm((prev) => ({ ...prev, train: { ...prev.train, ...patch } }));
    setCreatedJob(null);
    setComputeQuote(null);
    setComputeSession(null);
    setError(null);
  }

  function selectTask(taskType: TaskType) {
    const template = templates.find((item) => item.task_type === taskType);
    setForm((prev) =>
      template ? applyTemplate(prev, template) : { ...prev, taskType },
    );
    setPipeline(null);
    setDryRun(null);
    setCreatedJob(null);
    setComputeQuote(null);
    setComputeSession(null);
    setError(null);
  }

  function saveCurrentConfig() {
    const next = saveNamedTrainStudioConfig(configName, form, savedConfigsStorageKey);
    updateSavedConfigsUi({ selectedConfigId: next[0]?.id ?? "", configName: "" });
    setError(null);
  }

  function loadSelectedConfig() {
    const selected = savedConfigs.find((item) => item.id === selectedConfigId);
    if (!selected) return;
    setForm(selected.form);
    setCreatedJob(null);
    setComputeQuote(null);
    setComputeSession(null);
    setError(null);
  }

  function deleteSelectedConfig() {
    if (!selectedConfigId) return;
    const next = deleteSavedTrainStudioConfig(selectedConfigId, savedConfigsStorageKey);
    updateSavedConfigsUi({ selectedConfigId: next[0]?.id ?? "" });
    setError(null);
  }

  function toggleExport(format: ExportFormat) {
    setCreatedJob(null);
    setComputeQuote(null);
    setComputeSession(null);
    setForm((prev) => {
      const has = prev.exportFormats.includes(format);
      const next = has
        ? prev.exportFormats.filter((item) => item !== format)
        : [...prev.exportFormats, format];
      return { ...prev, exportFormats: next.length ? next : ["onnx"] };
    });
  }

  async function runYoloCheck() {
    setBusy("yolo");
    setError(null);
    try {
      setYoloCheck(await validateYoloDataset(form.datasetPath));
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  async function runPreview() {
    setBusy("preview");
    setError(null);
    try {
      const spec = buildTaskSpec(form);
      const validated = await validateTaskSpec(spec);
      setWarnings(validated.warnings);
      setPipeline(await previewPipeline(spec));
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  async function runDryRun() {
    setBusy("dry-run");
    setError(null);
    try {
      setDryRun(await generateDryRun(buildTaskSpec(form)));
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  async function createJobFromSpec() {
    setBusy("create-job");
    setError(null);
    try {
      const spec = buildTaskSpec(form);
      const validated = await validateTaskSpec(spec);
      const result = await createPipelineJob(spec);
      setWarnings([...validated.warnings, ...result.warnings]);
      setPipeline(result.pipeline);
      setDryRun(result.dry_run);
      setCreatedJob(result.job);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  async function refreshComputeQuote() {
    setBusy("quote-compute");
    setError(null);
    try {
      const quote = await quoteCompute(
        buildTaskSpec(form),
        form.marketProvider,
        form.computeChip,
        form.maxHours === "" ? null : Number(form.maxHours),
      );
      setComputeQuote(quote);
      setWarnings(quote.warnings);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  async function startComputeSession() {
    if (form.marketProvider === "autodl" && !autodlRealTrainingReady) {
      setError("AutoDL 真实训练尚未就绪，请先完成页面“真实接入状态”列出的配置。");
      return;
    }
    setBusy("start-compute");
    setError(null);
    try {
      const spec = buildTaskSpec(form);
      const quote = await quoteCompute(
        spec,
        form.marketProvider,
        form.computeChip,
        form.maxHours === "" ? null : Number(form.maxHours),
      );
      setComputeQuote(quote);
      if (!quote.selected_sku) {
        setWarnings(quote.warnings);
        return;
      }
      if (form.marketProvider === "autodl" && quote.enough_balance === false) {
        setWarnings(quote.warnings);
        setError("授权 AutoDL 账号真实余额不足，无法创建实例。");
        return;
      }
      if (
        form.marketProvider === "autodl" &&
        !window.confirm(
          `将创建真实 AutoDL ${computeChipLabel(form.marketProvider, form.computeChip)} 实例，` +
            `本地预计费用 ${formatCny(quote.estimated_cost_cents)}，最长 ${quote.max_hours} 小时。` +
            "实际费用以 AutoDL 账单为准，是否继续？",
        )
      ) {
        return;
      }
      const session = await createComputeSession({
        taskSpec: spec,
        skuId: quote.selected_sku.id,
        maxHours: quote.max_hours,
        jobId: createdJob?.id ?? null,
      });
      setComputeSession(session);
      if (form.marketProvider === "autodl") {
        setAutoDLWallet(await getAutoDLWalletBalance());
        setAutoDLWalletError(null);
      } else {
        setComputeAccount(await getComputeAccount());
      }
      setWarnings(quote.warnings);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  async function powerOffRealComputeSession() {
    if (!computeSession?.id || !computeSession.instance_id) return;
    if (
      !window.confirm(
        `将关闭 AutoDL 实例 ${computeSession.instance_id}。实例数据会保留，但关机过程可能中断正在运行的训练，是否继续？`,
      )
    ) {
      return;
    }
    setBusy("power-off-compute");
    setError(null);
    try {
      setComputeSession(await powerOffComputeSession(computeSession.id));
    } catch (err) {
      setError(apiErrorMessage(err));
      try {
        setComputeSession(await getComputeSession(computeSession.id));
      } catch {
        // Keep the original lifecycle error visible.
      }
    } finally {
      setBusy(null);
    }
  }

  async function releaseRealComputeSession() {
    if (!computeSession?.id || !computeSession.instance_id) return;
    if (
      !window.confirm(
        `将永久释放 AutoDL 实例 ${computeSession.instance_id}。实例内未下载的数据无法恢复，且必须先完成关机。是否确认释放？`,
      )
    ) {
      return;
    }
    setBusy("release-compute");
    setError(null);
    try {
      setComputeSession(await releaseComputeSession(computeSession.id));
      try {
        setAutoDLWallet(await getAutoDLWalletBalance());
        setAutoDLWalletError(null);
      } catch (err) {
        setAutoDLWalletError(apiErrorMessage(err));
      }
    } catch (err) {
      setError(apiErrorMessage(err));
      try {
        setComputeSession(await getComputeSession(computeSession.id));
      } catch {
        // Keep the original lifecycle error visible.
      }
    } finally {
      setBusy(null);
    }
  }

  async function addMockBalance() {
    setBusy("grant-balance");
    setError(null);
    try {
      setComputeAccount(await grantMockBalance(100));
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  async function refreshAutoDLWallet() {
    setBusy("refresh-autodl-wallet");
    setAutoDLWalletError(null);
    try {
      setAutoDLWallet(await getAutoDLWalletBalance());
    } catch (err) {
      setAutoDLWallet(null);
      setAutoDLWalletError(apiErrorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  const computeTraining = readComputeTraining(computeSession);
  const isRealAutoDLSession =
    computeSession?.provider === "autodl" &&
    computeSession.instance_id?.startsWith("pro-") === true;
  const lifecycleBusy =
    busy === "power-off-compute" || busy === "release-compute";
  const canPowerOffRealSession =
    isRealAutoDLSession &&
    !["stopping", "stopped", "releasing", "released"].includes(
      computeSession?.status ?? "",
    );
  const canReleaseRealSession =
    isRealAutoDLSession &&
    ["stopped", "completed", "failed"].includes(computeSession?.status ?? "");

  return (
    <div
      className={cn(
        "bg-background px-4 py-5 text-foreground md:px-8",
        embedded ? "h-full min-h-0 overflow-auto" : "",
      )}
    >
      <div className="mx-auto flex max-w-7xl flex-col gap-5">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {t("eyebrow")}
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight">
              {project ? t("projectTitle", { name: project.projectName }) : t("title")}
            </h1>
          </div>
          <div className="flex flex-wrap gap-2">
            <button className={secondaryButton} onClick={() => void runYoloCheck()} disabled={busy === "yolo"}>
              <i className="fa-solid fa-list-check" />
              {busy === "yolo" ? t("checking") : t("validateYolo")}
            </button>
            <button className={secondaryButton} onClick={() => { void runPreview(); setPreviewOpen(true); }} disabled={busy === "preview"}>
              <i className="fa-solid fa-diagram-project" />
              {busy === "preview" ? t("generating") : t("previewPipeline")}
            </button>
            <button className={secondaryButton} onClick={() => { void runDryRun(); setPreviewOpen(true); }} disabled={busy === "dry-run"}>
              <i className="fa-solid fa-terminal" />
              {busy === "dry-run" ? t("generating") : t("dryRun")}
            </button>
            <button className={secondaryButton} onClick={() => setPreviewOpen(true)}>
              <i className="fa-solid fa-magnifying-glass" />
              预览
            </button>
            <button className={primaryButton} onClick={() => void createJobFromSpec()} disabled={busy === "create-job" || !pipeline || !dryRun}>
              <i className="fa-solid fa-circle-plus" />
              {busy === "create-job" ? t("creatingJob") : t("createTrainingJob")}
            </button>
          </div>
        </header>

        {error ? <StatusBanner tone="error" lines={[error]} /> : null}
        {warnings.length ? <StatusBanner tone="warn" lines={warnings} /> : null}

        <main className="flex flex-col gap-5">
          <section className="flex flex-col gap-4">
            <Panel title={t("savedConfigs")} icon="fa-floppy-disk">
              <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto_auto]">
                <Field label={t("configName")}>
                  <input
                    className={inputClass}
                    placeholder={t("configNamePlaceholder")}
                    value={configName}
                    onChange={(event) => updateSavedConfigsUi({ configName: event.target.value })}
                  />
                </Field>
                <Field label={t("savedConfigs")}>
                  <select
                    className={selectClass}
                    value={selectedConfigId}
                    onChange={(event) => updateSavedConfigsUi({ selectedConfigId: event.target.value })}
                  >
                    <option value="">{t("noSavedConfig")}</option>
                    {savedConfigs.map((config) => (
                      <option key={config.id} value={config.id}>
                        {config.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <button className={`${primaryButton} self-end`} type="button" onClick={saveCurrentConfig}>
                  <i className="fa-solid fa-floppy-disk" />
                  {t("saveConfig")}
                </button>
                <div className="flex self-end gap-2">
                  <button
                    className={secondaryButton}
                    type="button"
                    onClick={loadSelectedConfig}
                    disabled={!selectedConfigId}
                  >
                    <i className="fa-solid fa-upload" />
                    {t("loadConfig")}
                  </button>
                  <button
                    className={secondaryButton}
                    type="button"
                    onClick={deleteSelectedConfig}
                    disabled={!selectedConfigId}
                  >
                    <i className="fa-solid fa-trash" />
                    {t("deleteConfig")}
                  </button>
                </div>
              </div>
            </Panel>

            <Panel title={t("taskType")} icon="fa-layer-group">
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
                {TASK_ORDER.map((taskType) => (
                  <button
                    key={taskType}
                    className={taskType === form.taskType ? selectedTile : tile}
                    onClick={() => selectTask(taskType)}
                    type="button"
                  >
                    <span className="text-sm font-semibold">{TASK_LABELS[taskType]}</span>
                    <span className="text-xs text-muted-foreground">
                      {templates.find((item) => item.task_type === taskType)?.description ?? "-"}
                    </span>
                  </button>
                ))}
              </div>
            </Panel>

            <Panel title={t("dataset")} icon="fa-database">
              <div className="grid gap-3 md:grid-cols-2">
                <Field label={t("datasetId")}>
                  <input
                    className={inputClass}
                    value={form.datasetId}
                    onChange={(event) => update({ datasetId: event.target.value })}
                  />
                </Field>
                <Field label={t("datasetVersion")}>
                  {project?.versions?.length ? (
                    <select
                      className={selectClass}
                      value={form.datasetVersionId}
                      onChange={(event) => update({ datasetVersionId: event.target.value })}
                    >
                      <option value="">{t("noDatasetVersion")}</option>
                      {project.versions.map((version) => (
                        <option key={version.id} value={version.id}>
                          {version.label}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      className={inputClass}
                      placeholder={project?.versionsLoading ? t("versionsLoading") : "v1 / optional"}
                      value={form.datasetVersionId}
                      onChange={(event) => update({ datasetVersionId: event.target.value })}
                    />
                  )}
                </Field>
                <Field label={t("datasetPath")} className="md:col-span-2">
                  <input
                    className={inputClass}
                    list="train-studio-dataset-paths"
                    value={form.datasetPath}
                    onChange={(event) => update({ datasetPath: event.target.value })}
                  />
                  <datalist id="train-studio-dataset-paths">
                    <option value={DEFAULT_LOCAL_DATASET_PATH} />
                  </datalist>
                </Field>
                <Field label={t("datasetFormat")}>
                  <select
                    className={selectClass}
                    value={form.datasetFormat}
                    onChange={(event) =>
                      update({ datasetFormat: event.target.value as DatasetFormat })
                    }
                  >
                    {datasetFormats.map((format) => (
                      <option key={format} value={format}>
                        {format}
                      </option>
                    ))}
                  </select>
                </Field>
                <div className="rounded-md border border-[var(--outline-variant)] bg-white/[0.02] p-3 text-sm">
                  {renderYoloCheck(yoloCheck)}
                </div>
              </div>
            </Panel>

            <Panel title={t("modelAndTrain")} icon="fa-microchip">
              <div className="grid gap-3 md:grid-cols-3">
                <Field label={t("model")}>
                  <select
                    className={selectClass}
                    value={form.modelName}
                    disabled={loadingTemplates}
                    onChange={(event) => update({ modelName: event.target.value })}
                  >
                    {modelOptions.map((model) => (
                      <option key={model.name} value={model.name}>
                        {model.label}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label={t("epochs")}>
                  <input
                    className={inputClass}
                    type="number"
                    min={1}
                    value={form.train.epochs}
                    onChange={(event) => updateTrain({ epochs: Number(event.target.value) })}
                  />
                </Field>
                <Field label={t("batch")}>
                  <select
                    className={selectClass}
                    value={String(form.train.batch)}
                    onChange={(event) =>
                      updateTrain({
                        batch: event.target.value === "auto" ? "auto" : Number(event.target.value),
                      })
                    }
                  >
                    <option value="auto">auto</option>
                    {[4, 8, 16, 32, 64].map((batch) => (
                      <option key={batch} value={batch}>
                        {batch}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label={t("imageSize")}>
                  <input
                    className={inputClass}
                    type="number"
                    min={32}
                    value={form.train.imgsz}
                    onChange={(event) => updateTrain({ imgsz: Number(event.target.value) })}
                  />
                </Field>
                <Field label={t("optimizer")}>
                  <input
                    className={inputClass}
                    value={form.train.optimizer}
                    onChange={(event) => updateTrain({ optimizer: event.target.value })}
                  />
                </Field>
                <Field label={t("learningRate")}>
                  <input
                    className={inputClass}
                    type="number"
                    step="0.0001"
                    value={form.train.lr}
                    onChange={(event) => updateTrain({ lr: Number(event.target.value) })}
                  />
                </Field>
              </div>
            </Panel>

            <Panel title={t("compression")} icon="fa-gauge-high">
              <div className="grid gap-3 lg:grid-cols-3">
                <ToggleBox
                  checked={form.distillEnabled}
                  title={t("distill")}
                  onChange={(checked) => update({ distillEnabled: checked })}
                >
                  <input
                    className={inputClass}
                    value={form.distillTeacher}
                    onChange={(event) => update({ distillTeacher: event.target.value })}
                  />
                </ToggleBox>
                <ToggleBox
                  checked={form.pruneEnabled}
                  title={t("prune")}
                  onChange={(checked) => update({ pruneEnabled: checked })}
                >
                  <select
                    className={selectClass}
                    value={form.pruneMethod}
                    onChange={(event) =>
                      update({ pruneMethod: event.target.value as TrainStudioFormState["pruneMethod"] })
                    }
                  >
                    <option value="magnitude">magnitude</option>
                    <option value="structured">structured</option>
                    <option value="unstructured">unstructured</option>
                    <option value="bn_channel">bn_channel</option>
                  </select>
                  <input
                    className={inputClass}
                    type="number"
                    min={0}
                    max={0.95}
                    step={0.05}
                    value={form.pruneRatio}
                    onChange={(event) => update({ pruneRatio: Number(event.target.value) })}
                  />
                </ToggleBox>
                <ToggleBox
                  checked={form.quantizeEnabled}
                  title={t("quantize")}
                  onChange={(checked) => update({ quantizeEnabled: checked })}
                >
                  <select
                    className={selectClass}
                    value={form.quantizeMethod}
                    onChange={(event) =>
                      update({ quantizeMethod: event.target.value as TrainStudioFormState["quantizeMethod"] })
                    }
                  >
                    <option value="fp16">fp16</option>
                    <option value="int8_ptq">int8_ptq</option>
                    <option value="int8_qat">int8_qat</option>
                  </select>
                  <select
                    className={selectClass}
                    value={form.quantizeBackend}
                    onChange={(event) =>
                      update({ quantizeBackend: event.target.value as TrainStudioFormState["quantizeBackend"] })
                    }
                  >
                    <option value="torch">torch</option>
                    <option value="onnxruntime">onnxruntime</option>
                    <option value="tensorrt">tensorrt</option>
                    <option value="ascend">ascend</option>
                  </select>
                </ToggleBox>
              </div>
            </Panel>

            <Panel title={t("computeAndExport")} icon="fa-cloud">
              <div className="grid gap-3 md:grid-cols-2">
                <Field label={t("marketProvider")}>
                  <select
                    className={selectClass}
                    value={form.marketProvider}
                    onChange={(event) =>
                      update({ marketProvider: event.target.value as ComputeMarketProvider })
                    }
                  >
                    {COMPUTE_MARKET_PROVIDERS.map((provider) => (
                      <option key={provider} value={provider}>
                        {COMPUTE_MARKET_PROVIDER_LABELS[provider]}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label={t("computeChip")}>
                  <select
                    className={selectClass}
                    value={form.computeChip}
                    onChange={(event) => update({ computeChip: event.target.value as ComputeChip })}
                  >
                    {COMPUTE_CHIPS.map((chip) => {
                      const sku = computeSkus.find(
                        (item) => item.provider === form.marketProvider && item.chip === chip,
                      );
                      const unavailable = computeSkus.length > 0 && (!sku || sku.available_count <= 0);
                      return (
                        <option key={chip} value={chip} disabled={unavailable}>
                          {computeChipLabel(form.marketProvider, chip)}
                          {unavailable ? " (不可用)" : ""}
                        </option>
                      );
                    })}
                  </select>
                </Field>
                <Field label={t("runtimeImage")}>
                  <select
                    className={selectClass}
                    value={form.runtimeImageId}
                    onChange={(event) => {
                      const image = AUTODL_IMAGE_ENVIRONMENTS.find(
                        (item) => item.id === event.target.value,
                      );
                      update({
                        runtimeImageId: event.target.value,
                        runtimeImageLabel: image?.label ?? "",
                      });
                    }}
                  >
                    {AUTODL_IMAGE_ENVIRONMENTS.map((image) => (
                      <option key={image.id} value={image.id}>
                        {image.label}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label={t("customRuntimeImage")}>
                  <input
                    className={inputClass}
                    disabled={form.runtimeImageId !== "custom"}
                    placeholder="image-xxxxxxxxxx"
                    value={form.customRuntimeImageId}
                    onChange={(event) => update({ customRuntimeImageId: event.target.value })}
                  />
                </Field>
                <Field label={t("provider")}>
                  <select
                    className={selectClass}
                    value={form.provider}
                    onChange={(event) => update({ provider: event.target.value as ComputeProviderName })}
                  >
                    {PROVIDERS.map((provider) => (
                      <option key={provider} value={provider}>
                        {PROVIDER_LABELS[provider]}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label={t("profileId")}>
                  <input
                    className={inputClass}
                    value={form.profileId}
                    onChange={(event) => update({ profileId: event.target.value })}
                  />
                </Field>
                <Field label={t("maxBudget")}>
                  <input
                    className={inputClass}
                    type="number"
                    value={form.maxBudget}
                    onChange={(event) =>
                      update({ maxBudget: event.target.value === "" ? "" : Number(event.target.value) })
                    }
                  />
                </Field>
                <Field label={t("maxHours")}>
                  <input
                    className={inputClass}
                    type="number"
                    value={form.maxHours}
                    onChange={(event) =>
                      update({ maxHours: event.target.value === "" ? "" : Number(event.target.value) })
                    }
                  />
                </Field>
              </div>
              <div className="mt-3 rounded-md border border-[var(--outline-variant)] bg-white/[0.02] p-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {form.marketProvider === "autodl" ? (
                    <>
                      <span className="text-muted-foreground">
                        {t("autodlRealBalance")}:{" "}
                        {autodlWallet ? formatMilliCny(autodlWallet.available_milli_cny) : "--"}
                        {autodlWallet?.voucher_balance_milli_cny
                          ? ` / ${t("autodlVoucher")}: ${formatMilliCny(autodlWallet.voucher_balance_milli_cny)}`
                          : ""}
                      </span>
                      <div className="w-full text-xs text-muted-foreground">
                        <i className="fa-solid fa-circle-info mr-1" aria-hidden="true" />
                        {t("autodlAccountNotice")}
                        {autodlWallet && autodlWallet.available_milli_cny <= 0 ? (
                          <span className="ml-1 text-destructive">
                            {t("autodlNegativeBalance")}
                          </span>
                        ) : null}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          className={secondaryButton}
                          type="button"
                          onClick={() => void refreshAutoDLWallet()}
                          disabled={busy === "refresh-autodl-wallet"}
                        >
                          <i className="fa-solid fa-rotate" />
                          {busy === "refresh-autodl-wallet"
                            ? t("refreshingBalance")
                            : t("refreshBalance")}
                        </button>
                        <a
                          className={secondaryButton}
                          href={
                            autodlWallet?.recharge_url ??
                            "https://www.autodl.com/console/homepage/personal"
                          }
                          target="_blank"
                          rel="noreferrer"
                        >
                          <i className="fa-solid fa-arrow-up-right-from-square" />
                          {t("autodlRecharge")}
                        </a>
                      </div>
                    </>
                  ) : (
                    <>
                      <span className="text-muted-foreground">
                        {t("mockBalance")}:{" "}
                        {computeAccount ? formatCny(computeAccount.available_cents) : "--"}
                        {computeAccount?.frozen_cents
                          ? ` / ${t("frozen")}: ${formatCny(computeAccount.frozen_cents)}`
                          : ""}
                      </span>
                      <button
                        className={secondaryButton}
                        type="button"
                        onClick={() => void addMockBalance()}
                        disabled={busy === "grant-balance"}
                      >
                        <i className="fa-solid fa-coins" />
                        {t("mockTopUp")}
                      </button>
                    </>
                  )}
                </div>
                {form.marketProvider === "autodl" && autodlWalletError ? (
                  <div className="mt-2 text-xs text-destructive">{autodlWalletError}</div>
                ) : null}
                <div className="mt-2 text-xs text-muted-foreground">
                  {form.marketProvider === "autodl"
                    ? t("autodlSkuEstimate")
                    : t("availableInventory")}
                  : {computeInventoryLabel(computeSkus, form.marketProvider, form.computeChip)}
                </div>
                <div className="mt-2 text-xs text-muted-foreground">
                  {renderProviderReadiness(computeProviderStatus, form.marketProvider, t)}
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    className={secondaryButton}
                    type="button"
                    onClick={() => void refreshComputeQuote()}
                    disabled={busy === "quote-compute"}
                  >
                    <i className="fa-solid fa-rotate" />
                    {busy === "quote-compute" ? t("quotingCompute") : t("quoteCompute")}
                  </button>
                  <button
                    className={primaryButton}
                    type="button"
                    onClick={() => void startComputeSession()}
                    disabled={
                      busy === "start-compute" ||
                      ["starting", "running"].includes(computeSession?.status ?? "") ||
                      (form.marketProvider === "autodl" && !autodlRealTrainingReady)
                    }
                  >
                    <i className="fa-solid fa-power-off" />
                    {busy === "start-compute"
                      ? t("startingCompute")
                      : form.marketProvider === "autodl"
                        ? t("startRealCompute")
                        : t("startCompute")}
                  </button>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {exportFormats.map((format) => (
                  <label key={format} className={chipClass}>
                    <input
                      type="checkbox"
                      checked={form.exportFormats.includes(format)}
                      onChange={() => toggleExport(format)}
                    />
                    {EXPORT_LABELS[format]}
                  </label>
                ))}
                <label className={chipClass}>
                  <input
                    type="checkbox"
                    checked={form.benchmark}
                    onChange={(event) => update({ benchmark: event.target.checked })}
                  />
                  Benchmark
                </label>
              </div>
            </Panel>
          </section>

          <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
            <DialogContent className="max-h-[90vh] !w-[70vw] !max-w-[70vw] overflow-x-hidden overflow-y-auto [&>*]:min-w-0">
              <DialogHeader>
                <DialogTitle>训练预览</DialogTitle>
              </DialogHeader>
              <div className="flex min-w-0 flex-col gap-4">
            <Panel title={t("computeQuotePanel")} icon="fa-server">
              {computeQuote ? (
                <div className="space-y-3 text-sm">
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
            </Panel>

            {computeSession ? (
              <Panel title={t("computeSessionPanel")} icon="fa-power-off">
                <div className="space-y-2 text-sm">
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
                  {isRealAutoDLSession ? (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        className={secondaryButton}
                        onClick={() => void powerOffRealComputeSession()}
                        disabled={!canPowerOffRealSession || lifecycleBusy}
                        aria-label={t("powerOffRealCompute")}
                        title={t("powerOffRealCompute")}
                      >
                        <i className="fa-solid fa-power-off" aria-hidden="true" />
                        {busy === "power-off-compute"
                          ? t("poweringOffRealCompute")
                          : t("powerOffRealCompute")}
                      </button>
                      <button
                        type="button"
                        className={dangerButton}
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
                      </button>
                    </div>
                  ) : null}
                  {computeTraining ? (
                    <div className="space-y-2 rounded-md border border-[var(--outline-variant)] p-3 text-xs">
                      <div className="grid grid-cols-2 gap-2 text-muted-foreground">
                        <span>训练阶段</span>
                        <span className="text-foreground">{computeTraining.stage ?? "--"}</span>
                        <span>进度</span>
                        <span className="text-foreground">{computeTraining.message ?? "--"}</span>
                      </div>
                      {computeTraining.logTail ? (
                        <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded-md bg-zinc-950 p-3 text-[11px] text-zinc-100">
                          {computeTraining.logTail}
                        </pre>
                      ) : null}
                      {computeTraining.artifacts.length ? (
                        <div className="flex flex-wrap gap-1">
                          {computeTraining.artifacts.map((artifact) => (
                            <span key={artifact.path || artifact.name} className={artifactClass}>
                              {artifact.name || artifact.path}
                            </span>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </Panel>
            ) : null}

            {createdJob ? (
              <Panel title={t("createdTrainingJob")} icon="fa-circle-check">
                <div className="space-y-2 text-sm">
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
                    <div className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-700 dark:bg-amber-950 dark:text-amber-300">
                      {t("syncingCloudStatus", {
                        defaultValue: `正在同步云状态... (${pollingMeta.remoteStatus || createdJob.status}, ${pollingMeta.syncMode || "polling"})`,
                      })}
                    </div>
                  ) : createdJob.mode === "cloud" && TERMINAL_JOB_STATUSES.has(createdJob.status) ? (
                    <div className="rounded-md bg-green-50 px-3 py-2 text-xs text-green-700 dark:bg-green-950 dark:text-green-300">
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
              </Panel>
            ) : null}

            <Panel title={t("pipelinePreview")} icon="fa-diagram-project">
              {pipeline ? (
                <div className="space-y-2">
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
            </Panel>

            <Panel title={t("dryRunCommand")} icon="fa-terminal">
              {dryRun ? (
                <div className="min-w-0 space-y-3">
                  <pre className="max-h-72 max-w-full overflow-x-auto whitespace-pre rounded-md bg-zinc-950 p-3 text-xs text-zinc-100">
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
            </Panel>

            <Panel title={t("dockerGuide")} icon="fa-box">
              <ol className="list-decimal space-y-2 pl-5 text-sm text-muted-foreground">
                <li>{t("dockerStep1")}</li>
                <li>{t("dockerStep2")}</li>
                <li>{t("dockerStep3")}</li>
              </ol>
              <pre className="mt-3 overflow-x-auto rounded-md bg-[var(--surface-container-high)] p-3 text-xs whitespace-pre">
                docker compose up --build{"\n"}# 前端 http://127.0.0.1:5173{"\n"}# 后端 http://127.0.0.1:5000/health
              </pre>
            </Panel>
              </div>
            </DialogContent>
          </Dialog>
        </main>
      </div>
    </div>
  );

}

export function TrainStudioPage() {
  return <TrainStudioPanel />;
}

function Panel({
  title,
  icon,
  children,
}: {
  title: string;
  icon: string;
  children: ReactNode;
}) {
  return (
    <section className="min-w-0 rounded-xl border border-white/[0.06] bg-[var(--surface-container)] p-5 shadow-none">
      <h2 className="mb-4 flex items-center gap-2 text-base font-semibold">
        <i className={`fa-solid ${icon} text-primary`} />
        {title}
      </h2>
      {children}
    </section>
  );
}

function Field({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <label className={`flex flex-col gap-1.5 text-sm ${className ?? ""}`}>
      <span className="text-sm font-medium text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

function ToggleBox({
  checked,
  title,
  onChange,
  children,
}: {
  checked: boolean;
  title: string;
  onChange: (checked: boolean) => void;
  children: ReactNode;
}) {
  return (
    <div className="rounded-md border border-[var(--outline-variant)] p-3">
      <label className="mb-3 flex items-center justify-between gap-3 text-sm font-semibold">
        <span>{title}</span>
        <input
          type="checkbox"
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
        />
      </label>
      <div className={checked ? "grid gap-2" : "pointer-events-none grid gap-2 opacity-45"}>
        {children}
      </div>
    </div>
  );
}

function StatusBanner({ tone, lines }: { tone: "error" | "warn"; lines: string[] }) {
  const color =
    tone === "error"
      ? "border-destructive/40 bg-destructive/10 text-destructive"
      : "border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-200";
  return (
    <div className={`rounded-md border px-3 py-2 text-sm ${color}`}>
      {lines.map((line) => (
        <div key={line}>{line}</div>
      ))}
    </div>
  );
}

function EmptyLine({ text }: { text: string }) {
  return (
    <div className="rounded-md border border-dashed border-[var(--outline-variant)] p-4 text-sm text-muted-foreground">
      {text}
    </div>
  );
}

function formatCny(cents: number): string {
  return `¥${(cents / 100).toFixed(2)}`;
}

function formatMilliCny(milliCny: number): string {
  return `¥${(milliCny / 1000).toFixed(2)}`;
}

function computeInventoryLabel(
  skus: ComputeSku[],
  provider: ComputeMarketProvider,
  chip: ComputeChip,
): string {
  const sku = skus.find((item) => item.provider === provider && item.chip === chip);
  if (!sku) return "--";
  return `${sku.available_count} / ${formatCny(sku.price_cents_per_hour)}/h / ${sku.gpu_memory_gb}GB`;
}

function renderProviderReadiness(
  status: ComputeProviderStatus | null,
  provider: ComputeMarketProvider,
  t: (key: string) => string,
) {
  if (!status) return `${t("providerReadiness")}: --`;
  const readiness = status.providers[provider];
  if (!readiness) return `${t("providerReadiness")}: --`;
  const state = readiness.configured
    ? t("providerReady")
    : `${t("providerMissing")}: ${readiness.missing.join(", ") || "--"}`;
  const createState =
    provider === "autodl"
      ? ` / AUTODL_ENABLE_REAL_CREATE=${status.autodl_real_create_enabled}` +
        ` / AUTODL_PROJECT_TRAINING_ENABLED=${status.autodl_project_training_enabled}`
      : "";
  return `${t("providerReadiness")}: ${readiness.label} / ${t("providerMode")} ${status.mode}${createState} / ${state}`;
}

function renderYoloCheck(check: YoloDatasetCheck | null) {
  if (!check) {
    return <span className="text-muted-foreground">YOLO 校验结果</span>;
  }
  return (
    <div className="space-y-2">
      <div className={check.valid ? "font-semibold text-emerald-600" : "font-semibold text-destructive"}>
        {check.valid ? "YOLO 结构可用" : "YOLO 结构需修复"}
      </div>
      <div className="text-xs text-muted-foreground">{check.root}</div>
      {check.splits.map((split) => (
        <div key={split.name} className="text-xs">
          {split.name}: {split.image_count} images / {split.label_count} labels
          {split.missing_label_count ? ` / missing ${split.missing_label_count}` : ""}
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

type ComputeTrainingView = {
  stage?: string;
  message?: string;
  logTail?: string;
  artifacts: Array<{ name?: string; path?: string }>;
};

function readComputeTraining(session: ComputeSession | null): ComputeTrainingView | null {
  if (!session) return null;
  const value = session.provider_payload.training;
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const training = value as Record<string, unknown>;
  const rawArtifacts = Array.isArray(training.artifacts) ? training.artifacts : [];
  const artifacts = rawArtifacts.flatMap((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return [];
    const artifact = item as Record<string, unknown>;
    return [{
      name: typeof artifact.name === "string" ? artifact.name : undefined,
      path: typeof artifact.path === "string" ? artifact.path : undefined,
    }];
  });
  return {
    stage: typeof training.stage === "string" ? training.stage : undefined,
    message: typeof training.message === "string" ? training.message : undefined,
    logTail: typeof training.log_tail === "string" ? training.log_tail : undefined,
    artifacts,
  };
}

const primaryButton =
  "inline-flex h-10 items-center gap-2 rounded-[var(--radius-full)] bg-primary px-6 text-sm font-medium text-primary-foreground shadow-none transition-colors hover:bg-[var(--primary-interactive-hover)] disabled:opacity-50";
const secondaryButton =
  "inline-flex h-10 items-center gap-2 rounded-[var(--radius-full)] bg-secondary px-6 text-sm font-medium text-secondary-foreground shadow-none transition-colors hover:bg-[var(--secondary-interactive-hover)] disabled:opacity-50";
const dangerButton =
  "inline-flex h-10 items-center gap-2 rounded-[var(--radius-full)] bg-destructive px-6 text-sm font-medium text-destructive-foreground shadow-none transition-colors hover:bg-destructive/90 disabled:opacity-50";
const inputClass =
  "h-10 w-full rounded-[var(--radius-full)] border border-[var(--outline-variant)] bg-background px-4 py-2 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-2 focus:border-primary disabled:opacity-50";
const selectClass =
  "h-10 w-full appearance-none rounded-[var(--radius-full)] border border-[var(--outline-variant)] bg-background px-4 pr-8 text-sm text-foreground outline-none transition-colors focus:border-2 focus:border-primary disabled:opacity-50";
const tile =
  "flex min-h-28 flex-col gap-2 rounded-xl border border-white/[0.06] bg-[var(--surface-container)] p-3 text-left shadow-none transition-colors hover:border-white/[0.12]";
const selectedTile =
  "flex min-h-28 flex-col gap-2 rounded-xl border border-primary bg-primary/10 p-3 text-left shadow-none transition";
const chipClass =
  "inline-flex h-9 items-center gap-2 rounded-md border border-[var(--outline-variant)] bg-[var(--surface-container)] px-3 text-sm";
const artifactClass =
  "rounded-md bg-[var(--surface-container-high)] px-2 py-1 text-[11px] text-muted-foreground";
