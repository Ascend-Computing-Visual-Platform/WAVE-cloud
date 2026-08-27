import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  createComputeSession,
  createPipelineJob,
  generateDryRun,
  getAutoDLWalletBalance,
  getHuaweiCredentialConfiguration,
  getComputeProviderStatus,
  getComputeArtifactDownloadUrl,
  getComputeSession,
  getHuaweiWalletBalance,
  listComputeSkus,
  listTaskTemplates,
  powerOffComputeSession,
  previewPipeline,
  quoteCompute,
  refreshJobStatus,
  releaseComputeSession,
  saveHuaweiCredentialConfiguration,
  deleteHuaweiCredentialConfiguration,
  validateTaskSpec,
  validateTrainingDataset,
  type HuaweiCredentialConfiguration,
} from "@/api/trainStudio";
import {
  getJob,
  getTrainingAgentStatus,
  patchJob,
  type TrainingAgentStatus,
} from "@/api/jobs";
import { apiErrorMessage } from "@/api/client";
import type { JobItem } from "@/types/api";
import type {
  AutoDLWalletBalance,
  HuaweiWalletBalance,
  ComputeProviderStatus,
  ComputeQuote,
  ComputeSession,
  ComputeSku,
  DryRunCommand,
  ExportFormat,
  DatasetStructureCheck,
  PipelinePreview,
  TaskSpecPayload,
  TaskTemplate,
  TaskType,
  TrainingExecutionMode,
} from "@/types/taskSpec";
import { IS_WAVE_CLIENT } from "@/brand";
import {
  applyTemplate,
  buildTaskSpec,
  computeChipLabel,
  COMPUTE_MARKET_PROVIDER_LABELS,
  deleteSavedTrainStudioConfig,
  loadSavedTrainStudioConfigs,
  loadStoredTrainStudioForm,
  saveNamedTrainStudioConfig,
  saveTrainStudioForm,
  type TrainStudioFormState,
} from "./trainStudioState";
import {
  formatCny,
  readComputeTraining,
  syncJobWithComputeSession,
} from "./utils";
import type { TrainStudioProjectBinding } from "./types";

const POLL_INTERVAL_MS = 10_000;
const TERMINAL_JOB_STATUSES = new Set(["succeeded", "failed", "stopped"]);
const EXPORT_ORDER: ExportFormat[] = ["torchscript", "onnx", "tensorrt", "ascend_om"];

export function useTrainStudio({
  project,
}: {
  project?: TrainStudioProjectBinding;
}) {
  const { t } = useTranslation("trainStudio");
  const storageKey = project?.projectSlug
    ? `wave.trainStudio.form.project.${project.projectSlug}`
    : undefined;
  const computeSessionStorageKey = storageKey
    ? `${storageKey}.computeSessionId`
    : "wave.trainStudio.computeSessionId";
  const createdJobStorageKey = storageKey
    ? `${storageKey}.createdJobId`
    : "wave.trainStudio.createdJobId";
  const savedConfigsStorageKey = storageKey ? `${storageKey}.savedConfigs` : undefined;
  const [form, setForm] = useState<TrainStudioFormState>(() => loadStoredTrainStudioForm(storageKey));
  const [savedConfigsUi, setSavedConfigsUi] = useState({
    storageKey: savedConfigsStorageKey,
    configName: "",
    selectedConfigId: "",
  });
  const [templates, setTemplates] = useState<TaskTemplate[]>([]);
  const [loadingTemplates, setLoadingTemplates] = useState(true);
  const [datasetCheck, setDatasetCheck] = useState<DatasetStructureCheck | null>(null);
  const [pipeline, setPipeline] = useState<PipelinePreview | null>(null);
  const [dryRun, setDryRun] = useState<DryRunCommand | null>(null);
  const [createdJob, setCreatedJob] = useState<JobItem | null>(null);
  const [computeSkus, setComputeSkus] = useState<ComputeSku[]>([]);
  const [autodlWallet, setAutoDLWallet] = useState<AutoDLWalletBalance | null>(null);
  const [autodlWalletError, setAutoDLWalletError] = useState<string | null>(null);
  const [huaweiWallet, setHuaweiWallet] = useState<HuaweiWalletBalance | null>(null);
  const [huaweiWalletError, setHuaweiWalletError] = useState<string | null>(null);
  const [huaweiCredential, setHuaweiCredential] =
    useState<HuaweiCredentialConfiguration | null>(null);
  const [huaweiCredentialOpen, setHuaweiCredentialOpen] = useState(false);
  const [huaweiAccessKey, setHuaweiAccessKey] = useState("");
  const [huaweiSecretKey, setHuaweiSecretKey] = useState("");
  const [computeProviderStatus, setComputeProviderStatus] =
    useState<ComputeProviderStatus | null>(null);
  const [trainingAgentStatus, setTrainingAgentStatus] =
    useState<TrainingAgentStatus | null>(null);
  const [computeQuote, setComputeQuote] = useState<ComputeQuote | null>(null);
  const [computeSession, setComputeSession] = useState<ComputeSession | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5 | 6 | 7 | 8>(1);
  const autoPreviewRef = useRef(false);

  // ---- cloud job polling ----
  const [pollingActive, setPollingActive] = useState(false);
  const [pollingMeta, setPollingMeta] = useState<{
    remoteStatus?: string | null;
    syncMode?: string | null;
    pollErrors?: string[];
  }>({});
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const jobIdRef = useRef(createdJob?.id);
  const appliedModelPresetRef = useRef<string | null>(null);

  // Keep jobIdRef in sync so interval callback never reads stale closure
  useEffect(() => {
    jobIdRef.current = createdJob?.id;
  }, [createdJob?.id]);

  // Manage polling interval lifecycle
  useEffect(() => {
    cleanupPolling();

    const shouldPoll =
      createdJob &&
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
          const refresh =
            createdJob.mode === "cloud"
              ? await refreshJobStatus(jobId)
              : {
                  job: await getJob(jobId),
                  remote_status: "local_gpu",
                  mode: "local-agent",
                  errors: [] as string[],
                };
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
    if (
      IS_WAVE_CLIENT ||
      form.executionMode !== "cloud" ||
      (form.marketProvider !== "autodl" && form.marketProvider !== "huawei_cloud")
    ) return;
    void (async () => {
      try {
        if (form.marketProvider === "autodl") {
          setAutoDLWallet(await getAutoDLWalletBalance());
          setAutoDLWalletError(null);
        } else {
          setHuaweiWallet(await getHuaweiWalletBalance());
          setHuaweiWalletError(null);
        }
      } catch (err) {
        if (form.marketProvider === "autodl") {
          setAutoDLWallet(null);
          setAutoDLWalletError(apiErrorMessage(err));
        } else {
          setHuaweiWallet(null);
          setHuaweiWalletError(apiErrorMessage(err));
        }
      }
    })();
  }, [form.executionMode, form.marketProvider]);

  useEffect(() => {
    if (
      IS_WAVE_CLIENT ||
      form.executionMode !== "cloud" ||
      form.marketProvider !== "huawei_cloud"
    ) return;
    void getHuaweiCredentialConfiguration()
      .then(setHuaweiCredential)
      .catch((err) => setHuaweiWalletError(apiErrorMessage(err)));
  }, [form.executionMode, form.marketProvider]);

  useEffect(() => {
    saveTrainStudioForm(form, storageKey);
  }, [form, storageKey]);

  useEffect(() => {
    if (createdJob?.id) {
      window.localStorage.setItem(createdJobStorageKey, createdJob.id);
    }
  }, [createdJob?.id, createdJobStorageKey]);

  useEffect(() => {
    if (form.executionMode !== "local") return;
    const jobId = window.localStorage.getItem(createdJobStorageKey);
    if (!jobId) return;
    let cancelled = false;
    void getJob(jobId)
      .then((job) => {
        if (!cancelled && job.mode === "local") setCreatedJob(job);
      })
      .catch(() => window.localStorage.removeItem(createdJobStorageKey));
    return () => {
      cancelled = true;
    };
  }, [createdJobStorageKey, form.executionMode]);

  useEffect(() => {
    if (IS_WAVE_CLIENT || form.executionMode !== "cloud") {
      window.localStorage.removeItem(computeSessionStorageKey);
      return;
    }
    const sessionId = window.localStorage.getItem(computeSessionStorageKey);
    let cancelled = false;
    const recoverSession = async () => {
      if (sessionId) {
        try {
          return await getComputeSession(sessionId);
        } catch {
          window.localStorage.removeItem(computeSessionStorageKey);
        }
      }
      return null;
    };
    void recoverSession()
      .then(async (session) => {
        if (cancelled || !session) return;
        setComputeSession(session);
        if (session.job_id) {
          try {
            const job = await getJob(session.job_id);
            if (!cancelled) setCreatedJob(job);
          } catch {
            // The compute session remains useful even if its linked job was removed.
          }
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [computeSessionStorageKey, form.executionMode]);

  useEffect(() => {
    if (IS_WAVE_CLIENT) return;
    if (computeSession?.id) {
      window.localStorage.setItem(computeSessionStorageKey, computeSession.id);
    }
  }, [computeSession?.id, computeSessionStorageKey]);

  useEffect(() => {
    if (IS_WAVE_CLIENT) return;
    if (form.executionMode !== "cloud") return;
    void (async () => {
      try {
        setComputeSkus(await listComputeSkus());
      } catch (err) {
        setError(apiErrorMessage(err));
      }
    })();
  }, [form.executionMode]);

  useEffect(() => {
    if (IS_WAVE_CLIENT) return;
    if (form.executionMode !== "cloud") return;
    void (async () => {
      try {
        setComputeProviderStatus(await getComputeProviderStatus(form.computeChip));
      } catch (err) {
        setError(apiErrorMessage(err));
      }
    })();
  }, [form.computeChip, form.executionMode]);

  useEffect(() => {
    let cancelled = false;
    if (form.executionMode !== "local") {
      return () => {
        cancelled = true;
      };
    }
    const refresh = async () => {
      try {
        const status = await getTrainingAgentStatus();
        if (!cancelled) setTrainingAgentStatus(status);
      } catch {
        if (!cancelled) setTrainingAgentStatus(null);
      }
    };
    void refresh();
    const timer = window.setInterval(() => void refresh(), 5_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [form.executionMode]);

  useEffect(() => {
    if (IS_WAVE_CLIENT) return;
    const sessionId = computeSession?.id;
    const status = computeSession?.status;
    if (
      !sessionId ||
      !["queued", "starting", "running", "stopping", "releasing"].includes(status ?? "")
    ) {
      return;
    }

    let cancelled = false;
    const refresh = async () => {
      try {
        const latest = await getComputeSession(sessionId);
        if (!cancelled) {
          setComputeSession(latest);
          setCreatedJob((current) => syncJobWithComputeSession(current, latest));
        }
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
      if (
        prev.datasetId === datasetId &&
        prev.datasetVersionId === datasetVersionId &&
        prev.datasetPath === ""
      ) return prev;
      return { ...prev, datasetId, datasetVersionId, datasetPath: "" };
    });
  }, [project]);

  useEffect(() => {
    const preset = project?.modelPreset;
    if (!preset || templates.length === 0) return;
    const presetKey = `${preset.taskType}:${preset.modelName}:${preset.variant ?? ""}:${preset.checkpoint ?? ""}`;
    if (appliedModelPresetRef.current === presetKey) return;
    const template = templates.find((item) => item.task_type === preset.taskType);
    if (
      !template ||
      !template.recommended_models.some((model) => model.name === preset.modelName)
    ) return;
    appliedModelPresetRef.current = presetKey;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setForm((previous) => ({
      ...applyTemplate(previous, template),
      modelName: preset.modelName,
      modelCheckpoint: preset.checkpoint ?? "",
    }));
    setCreatedJob(null);
    setComputeQuote(null);
    setComputeSession(null);
    setError(null);
  }, [project?.modelPreset, templates]);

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
    computeProviderStatus?.mode === 'live' &&
    computeProviderStatus.autodl_real_create_enabled &&
    computeProviderStatus.autodl_project_training_enabled &&
    computeProviderStatus.providers.autodl?.configured === true;
  const selectedCloudProviderReady =
    computeProviderStatus?.mode === 'live' &&
    (computeProviderStatus.providers[form.marketProvider]?.configured === true &&
      (form.marketProvider !== "huawei_cloud" ||
        computeProviderStatus.modelarts_project_training_enabled) &&
      (form.marketProvider !== "aliyun_cloud" ||
        computeProviderStatus.aliyun_project_training_enabled));
  const selectedProviderReady =
    form.executionMode === "local"
      ? trainingAgentStatus?.configured === true &&
        trainingAgentStatus.online === true &&
        trainingAgentStatus.capabilities?.ready !== false
      : selectedCloudProviderReady;
  const providerUnreadyReason = (() => {
    if (selectedProviderReady) return "";
    if (busy === "create-job") return "";
    if (form.executionMode === "local") {
      if (
        trainingAgentStatus?.configured === true &&
        trainingAgentStatus.online === true &&
        trainingAgentStatus.capabilities?.ready === false
      )
        return trainingAgentStatus.capabilities.issues[0] ?? "本机 GPU 训练环境未就绪";
      if (!trainingAgentStatus) return "正在检测本机训练 Agent 状态…";
      if (trainingAgentStatus.configured !== true)
        return "本机训练 Agent 尚未配置，请先安装并配置训练 Agent";
      if (trainingAgentStatus.online !== true)
        return "本机训练 Agent 不在线，请启动本地训练 Agent";
      return "本机训练 Agent 未就绪";
    }
    if (!computeProviderStatus) return "正在检测算力平台状态…";
    if (computeProviderStatus.mode !== "live")
      return "算力平台当前处于模拟模式，无法创建真实训练任务";
    const providerCfg = computeProviderStatus.providers[form.marketProvider];
    if (!providerCfg || providerCfg.configured !== true)
      return "当前算力平台尚未配置，无法创建训练任务";
    if (
      form.marketProvider === "huawei_cloud" &&
      computeProviderStatus.modelarts_project_training_enabled !== true
    )
      return "华为云 ModelArts 项目训练未启用";
    if (
      form.marketProvider === "aliyun_cloud" &&
      computeProviderStatus.aliyun_project_training_enabled !== true
    )
      return "阿里云 PAI 项目训练未启用";
    return "算力平台未就绪";
  })();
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
    autoPreviewRef.current = false;
  }

  function setTrainingExecutionMode(mode: TrainingExecutionMode) {
    setForm((prev) => ({
      ...prev,
      executionMode: mode,
      provider: mode === "local" ? "local_gpu_agent" : "huawei_modelarts",
      profileId: "",
      maxBudget: mode === "local" ? "" : prev.maxBudget === "" ? 30 : prev.maxBudget,
      maxHours: mode === "local" ? "" : prev.maxHours === "" ? 2 : prev.maxHours,
    }));
    setCreatedJob(null);
    setComputeQuote(null);
    setComputeSession(null);
    if (mode === "local") {
      setComputeSkus([]);
      setComputeProviderStatus(null);
    } else {
      setTrainingAgentStatus(null);
    }
    setError(null);
    setWarnings([]);
    window.localStorage.removeItem(createdJobStorageKey);
    window.localStorage.removeItem(computeSessionStorageKey);
    autoPreviewRef.current = false;
  }

  function updateTrain(patch: Partial<TrainStudioFormState["train"]>) {
    setForm((prev) => ({ ...prev, train: { ...prev.train, ...patch } }));
    setCreatedJob(null);
    setComputeQuote(null);
    setComputeSession(null);
    setError(null);
    autoPreviewRef.current = false;
  }

  function selectTask(taskType: TaskType) {
    const template = templates.find((item) => item.task_type === taskType);
    setForm((prev) =>
      template ? applyTemplate(prev, template) : { ...prev, taskType },
    );
    setPipeline(null);
    setDatasetCheck(null);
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

  async function runDatasetCheck() {
    setBusy("yolo");
    setError(null);
    try {
      setDatasetCheck(await validateTrainingDataset(buildTaskSpec(form)));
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

  async function generateQuote() {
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

  useEffect(() => {
    if (step === 8 && !autoPreviewRef.current) {
      autoPreviewRef.current = true;
      void runPreview();
      void runDryRun();
      if (form.executionMode === "cloud") {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        void generateQuote();
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  async function createJobFromSpec() {
    if (!selectedProviderReady) {
      setError(t("providerNotReady"));
      return;
    }
    if (computeSession && !TERMINAL_JOB_STATUSES.has(computeSession.status)) {
      setError(t("sessionAlreadyRunning"));
      return;
    }
    setBusy("create-job");
    setError(null);
    try {
      const spec = buildTaskSpec(form);
      const validated = await validateTaskSpec(spec);
      const cloudQuote =
        form.executionMode === "cloud"
          ? await prepareCloudQuote(spec)
          : null;
      if (form.executionMode === "cloud" && !cloudQuote) return;

      const result = await createPipelineJob(spec);
      setWarnings([
        ...validated.warnings,
        ...(cloudQuote?.warnings ?? []),
        ...result.warnings,
      ]);
      setPipeline(result.pipeline);
      setDryRun(result.dry_run);
      setCreatedJob(result.job);
      if (form.executionMode === "cloud" && cloudQuote) {
        try {
          await createComputeSessionForSpec(spec, result.job.id, cloudQuote);
        } catch (err) {
          try {
            setCreatedJob(await patchJob(result.job.id, { status: "failed" }));
          } catch {
            // The compute endpoint also persists cloud submission failures.
          }
          throw err;
        }
      }
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  async function prepareCloudQuote(
    spec: TaskSpecPayload,
  ): Promise<ComputeQuote | null> {
    if (form.marketProvider === "autodl" && !autodlRealTrainingReady) {
      throw new Error(t("autodlNotReady"));
    }
    const quote = await quoteCompute(
      spec,
      form.marketProvider,
      form.computeChip,
      form.maxHours === "" ? null : Number(form.maxHours),
    );
    setComputeQuote(quote);
    setWarnings(quote.warnings);
    if (!quote.selected_sku) throw new Error(t("noAvailableSku"));
    if (form.marketProvider === "autodl" && quote.enough_balance === false) {
      throw new Error(t("autodlBalanceInsufficient"));
    }
    const confirmation =
      form.marketProvider === "autodl"
        ? t("confirmAutodlCreate", {
            chip: computeChipLabel(form.marketProvider, form.computeChip),
            cost: formatCny(quote.estimated_cost_cents),
            hours: String(quote.max_hours),
          })
        : form.marketProvider === "huawei_cloud"
          ? t("confirmHuaweiCreate", {
              chip: computeChipLabel(form.marketProvider, form.computeChip),
              cost: formatCny(quote.estimated_cost_cents),
              hours: String(quote.max_hours),
            })
          : t("confirmCloudCreate", {
              provider: COMPUTE_MARKET_PROVIDER_LABELS[form.marketProvider],
              chip: computeChipLabel(form.marketProvider, form.computeChip),
              cost: formatCny(quote.estimated_cost_cents),
              hours: String(quote.max_hours),
            });
    return window.confirm(confirmation) ? quote : null;
  }

  async function createComputeSessionForSpec(
    spec: TaskSpecPayload,
    jobId: string,
    quote: ComputeQuote,
  ) {
    if (!quote.selected_sku) throw new Error(t("noAvailableSku"));
    const session = await createComputeSession({
      taskSpec: spec,
      skuId: quote.selected_sku.id,
      maxHours: quote.max_hours,
      jobId,
    });
    setComputeSession(session);
    setCreatedJob((current) => syncJobWithComputeSession(current, session));
    if (form.marketProvider === "autodl") {
      setAutoDLWallet(await getAutoDLWalletBalance());
      setAutoDLWalletError(null);
    } else if (form.marketProvider === "huawei_cloud") {
      setHuaweiWallet(await getHuaweiWalletBalance());
      setHuaweiWalletError(null);
    }
  }

  async function powerOffRealComputeSession() {
    if (!computeSession?.id || !computeSession.instance_id) return;
    const provider = COMPUTE_MARKET_PROVIDER_LABELS[computeSession.provider];
    if (!window.confirm(t('confirmPowerOff', { provider, instanceId: computeSession.instance_id }))) return;
    setBusy('power-off-compute');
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
    const provider = COMPUTE_MARKET_PROVIDER_LABELS[computeSession.provider];
    if (!window.confirm(t('confirmRelease', { provider, instanceId: computeSession.instance_id }))) return;
    setBusy('release-compute');
    setError(null);
    try {
      setComputeSession(await releaseComputeSession(computeSession.id));
      if (computeSession.provider === 'autodl') {
        try {
          setAutoDLWallet(await getAutoDLWalletBalance());
          setAutoDLWalletError(null);
        } catch (err) {
          setAutoDLWalletError(apiErrorMessage(err));
        }
      } else if (computeSession.provider === 'huawei_cloud') {
        try {
          setHuaweiWallet(await getHuaweiWalletBalance());
          setHuaweiWalletError(null);
        } catch (err) {
          setHuaweiWalletError(apiErrorMessage(err));
        }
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

  async function downloadComputeArtifact(artifactUri: string, filename?: string) {
    if (!computeSession?.id) return;
    setBusy(`download-artifact:${artifactUri}`);
    setError(null);
    try {
      const result = await getComputeArtifactDownloadUrl(computeSession.id, artifactUri);
      const anchor = document.createElement("a");
      anchor.href = result.url;
      anchor.target = "_blank";
      anchor.rel = "noopener noreferrer";
      if (filename) anchor.download = filename;
      anchor.click();
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setBusy(null);
    }
  }
  async function refreshTrainingAgentStatus() {
    setBusy("refresh-training-agent");
    try {
      setTrainingAgentStatus(await getTrainingAgentStatus());
      setError(null);
    } catch (err) {
      setTrainingAgentStatus(null);
      setError(apiErrorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  async function refreshAutoDLWallet() {
    setBusy('refresh-autodl-wallet');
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
  async function refreshHuaweiWallet() {
    setBusy('refresh-huawei-wallet');
    setHuaweiWalletError(null);
    try {
      setHuaweiWallet(await getHuaweiWalletBalance());
    } catch (err) {
      setHuaweiWallet(null);
      setHuaweiWalletError(apiErrorMessage(err));
    } finally {
      setBusy(null);
    }
  }
  async function saveHuaweiCredentials() {
    const accessKey = huaweiAccessKey.trim();
    const secretKey = huaweiSecretKey.trim();
    if (!accessKey || !secretKey) {
      setHuaweiWalletError(t("huaweiCredentialRequired"));
      return;
    }
    setBusy("save-huawei-credentials");
    setHuaweiWalletError(null);
    try {
      const saved = await saveHuaweiCredentialConfiguration({
        access_key: accessKey,
        secret_key: secretKey,
      });
      setHuaweiCredential(saved);
      setHuaweiAccessKey("");
      setHuaweiSecretKey("");
      setHuaweiCredentialOpen(false);
      setComputeProviderStatus(await getComputeProviderStatus(form.computeChip));
      await refreshHuaweiWallet();
    } catch (err) {
      setHuaweiWalletError(apiErrorMessage(err));
    } finally {
      setBusy(null);
    }
  }
  async function deleteHuaweiCredentials() {
    if (!window.confirm(t("huaweiCredentialDeleteConfirm"))) return;
    setBusy("delete-huawei-credentials");
    setHuaweiWalletError(null);
    try {
      await deleteHuaweiCredentialConfiguration();
      setHuaweiCredential(await getHuaweiCredentialConfiguration());
      setHuaweiWallet(null);
      setComputeProviderStatus(await getComputeProviderStatus(form.computeChip));
    } catch (err) {
      setHuaweiWalletError(apiErrorMessage(err));
    } finally {
      setBusy(null);
    }
  }
  const computeTraining = readComputeTraining(computeSession);
  const isManagedCloudSession =
    computeSession?.provider === 'huawei_cloud' ||
    computeSession?.provider === 'aliyun_cloud';
  const isRealCloudSession =
    Boolean(computeSession?.instance_id) &&
    computeSession?.instance_id?.startsWith('sim-') === false &&
    (isManagedCloudSession ||
      (computeSession?.provider === 'autodl' &&
        computeSession?.instance_id?.startsWith('pro-') === true));
  const lifecycleBusy =
    busy === 'power-off-compute' || busy === 'release-compute';
  const canPowerOffRealSession =
    isRealCloudSession &&
    !['stopping', 'stopped', 'succeeded', 'failed', 'releasing', 'released'].includes(
      computeSession?.status ?? '',
    );
  const canReleaseRealSession =
    isRealCloudSession &&
    ['stopped', 'succeeded', 'failed'].includes(computeSession?.status ?? '');

  const stepUnreadyReason = (stepNum: number): string => {
    switch (stepNum) {
      case 3:
        if (!project && form.datasetId.trim() === "" && form.datasetPath.trim() === "")
          return "请填写数据集 ID 或本地数据集路径";
        return "";
      case 4:
        if (form.modelName.trim() === "") return "请选择模型";
        if (form.distillEnabled && form.distillTeacher.trim() === "")
          return "蒸馏已开启，请填写教师模型";
        if (!(Number(form.train.epochs) >= 1))
          return "训练轮数（epochs）至少为 1";
        if (!(Number(form.train.imgsz) >= 32))
          return "输入图片尺寸（imgsz）至少为 32";
        if (!(Number(form.train.lr) > 0))
          return "学习率需大于 0";
        if (form.train.optimizer.trim() === "") return "请填写优化器";
        return "";
      case 5:
        if (form.pruneEnabled && (form.pruneRatio < 0 || form.pruneRatio > 0.95))
          return "剪枝比例需在 0~0.95 之间";
        if (form.distillEnabled && form.distillTeacher.trim() === "")
          return "蒸馏已开启，请填写教师模型";
        return "";
      case 6:
        if (form.executionMode === "cloud") {
          if (form.computeChip.trim() === "") return "请选择算力芯片";
          const chipSku = computeSkus.find(
            (item) => item.provider === form.marketProvider && item.chip === form.computeChip,
          );
          const chipUnavailable =
            computeSkus.length > 0 && (!chipSku || chipSku.available_count <= 0);
          if (chipUnavailable) return "所选芯片当前无可用库存，请更换芯片或平台";
        }
        if (
          form.executionMode === "cloud" &&
          form.runtimeImageId === "custom" &&
          form.customRuntimeImageId.trim() === ""
        )
          return "已选择自定义镜像，请填写镜像 ID";
        if (
          form.executionMode === "cloud" &&
          form.maxBudget !== "" &&
          Number(form.maxBudget) < 0
        )
          return "预算不能为负数";
        if (
          form.executionMode === "cloud" &&
          form.maxHours !== "" &&
          Number(form.maxHours) <= 0
        )
          return "时长需大于 0";
        return "";
      case 7:
        if (form.exportFormats.length === 0) return "请至少选择一种导出格式";
        return "";
      default:
        return "";
    }
  };
  const isStepComplete: Record<number, boolean> = {
    1: true,
    2: true,
    3: stepUnreadyReason(3) === "",
    4: stepUnreadyReason(4) === "",
    5: stepUnreadyReason(5) === "",
    6: stepUnreadyReason(6) === "",
    7: stepUnreadyReason(7) === "",
    8: true,
  };

  return {
    t,
    project,
    form,
    isStepComplete,
    stepUnreadyReason,
    update,
    setTrainingExecutionMode,
    updateTrain,
    selectTask,
    savedConfigsUi,
    updateSavedConfigsUi,
    savedConfigs,
    configName,
    selectedConfigId,
    saveCurrentConfig,
    loadSelectedConfig,
    deleteSelectedConfig,
    templates,
    loadingTemplates,
    currentTemplate,
    modelOptions,
    datasetFormats,
    exportFormats,
    toggleExport,
    datasetCheck,
    runDatasetCheck,
    pipeline,
    dryRun,
    runPreview,
    runDryRun,
    createdJob,
    createJobFromSpec,
    computeSkus,
    computeProviderStatus,
    trainingAgentStatus,
    refreshTrainingAgentStatus,
    computeQuote,
    computeSession,
    powerOffRealComputeSession,
    releaseRealComputeSession,
    downloadComputeArtifact,
    computeTraining,
    isRealCloudSession,
    canPowerOffRealSession,
    canReleaseRealSession,
    lifecycleBusy,
    selectedProviderReady,
    providerUnreadyReason,
    selectedCloudProviderReady,
    autodlRealTrainingReady,
    autodlWallet,
    autodlWalletError,
    refreshAutoDLWallet,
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
    warnings,
    busy,
    error,
    step,
    setStep,
    pollingActive,
    pollingMeta,
  };
}

export type TrainStudioStore = ReturnType<typeof useTrainStudio>;
