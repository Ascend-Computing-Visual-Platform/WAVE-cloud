import { startTransition, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Download, ExternalLink, RefreshCw } from "lucide-react";
import {
  createComputeSession,
  createPipelineJob,
  generateDryRun,
  getAutoDLWalletBalance,
  getHuaweiCredentialConfiguration,
  getComputeProviderStatus,
  getComputeArtifactDownloadUrl,
  getComputeSession,
  listComputeSessions,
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
  checkSshConnectivity,
  listAutoDLInstances,
  powerOnAutoDLInstance,
  powerOffAutoDLInstance,
  releaseAutoDLInstance,
  listBillingLedger,
  grantMockBalanceIdempotent,
  type AutoDLInstance,
  type BillingLedgerEntry,
  type HuaweiCredentialConfiguration,
} from "@/api/trainStudio";
import { createCodeArtsBinding, listCodeArtsRepos } from "@/api/train";
import type { CodeArtsRepoItem } from "@/types/api";
import {
  getJob,
  getTrainingAgentStatus,
  type TrainingAgentStatus,
} from "@/api/jobs";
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
  HuaweiWalletBalance,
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
  DatasetStructureCheck,
  PipelinePreview,
  TaskSpecPayload,
  TaskTemplate,
  TaskType,
} from "@/types/taskSpec";
import { cn } from "@/lib/utils";
import { readComputeArtifacts } from "@/pages/TrainStudio/computeTrainingArtifacts";
import { IS_WAVE_CLIENT } from "@/brand";
import { PageHeader } from "@/components/ui/layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { M3Select } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import {
  applyTemplate,
  AUTODL_IMAGE_ENVIRONMENTS,
  buildTaskSpec,
  computeChipLabel,
  COMPUTE_CHIPS,
  COMPUTE_MARKET_PROVIDER_LABELS,
  COMPUTE_MARKET_PROVIDERS,
  deleteSavedTrainStudioConfig,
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
  projectId?: number;
  projectSlug: string;
  projectName: string;
  datasetId?: string;
  defaultVersionId?: string;
  versions?: TrainStudioVersionOption[];
  versionsLoading?: boolean;
  modelPreset?: {
    taskType: TaskType;
    modelName: string;
    variant?: string;
    checkpoint?: string;
  };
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
  const computeSessionStorageKey = storageKey
    ? `${storageKey}.computeSessionId`
    : "wave.trainStudio.computeSessionId";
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
  const [sshStatus, setSshStatus] = useState<{ ssh?: { connected?: boolean }; docker?: { available?: boolean } } | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);

  // ---- AutoDL 实例 + 账单流水 ----
  const [autoDLInstances, setAutoDLInstances] = useState<AutoDLInstance[]>([]);
  const [autoDLInstancesLoading, setAutoDLInstancesLoading] = useState(false);
  const [billingLedger, setBillingLedger] = useState<BillingLedgerEntry[]>([]);
  const [billingLedgerLoading, setBillingLedgerLoading] = useState(false);
  const [mockGrantAmount, setMockGrantAmount] = useState("10");
  const [mockGranting, setMockGranting] = useState(false);
  const autodlBusyRef = useRef<string | null>(null);

  // ---- CodeArts 代码仓库 ----
  const [codeArtsRepos, setCodeArtsRepos] = useState<CodeArtsRepoItem[]>([]);
  const [codeArtsLoading, setCodeArtsLoading] = useState(false);
  const [codeArtsRepoUrl, setCodeArtsRepoUrl] = useState("");
  const [codeArtsRepoBranch, setCodeArtsRepoBranch] = useState("");
  const [codeArtsBinding, setCodeArtsBinding] = useState(false);

  // ---- cloud job polling ----
  const [pollingActive, setPollingActive] = useState(false);
  const [pollingMeta, setPollingMeta] = useState<{
    remoteStatus?: string;
    syncMode?: string;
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
    if (IS_WAVE_CLIENT) return;
    if (form.marketProvider !== "autodl" && form.marketProvider !== "huawei_cloud") return;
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
  }, [form.marketProvider]);

  useEffect(() => {
    if (IS_WAVE_CLIENT || form.marketProvider !== "huawei_cloud") return;
    void getHuaweiCredentialConfiguration()
      .then(setHuaweiCredential)
      .catch((err) => setHuaweiWalletError(apiErrorMessage(err)));
  }, [form.marketProvider]);

  useEffect(() => {
    saveTrainStudioForm(form, storageKey);
  }, [form, storageKey]);

  useEffect(() => {
    if (IS_WAVE_CLIENT) {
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
      const sessions = await listComputeSessions({
        projectId: project?.projectId,
        limit: 1,
      });
      return sessions[0] ?? null;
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
  }, [computeSessionStorageKey, project?.projectId]);

  useEffect(() => {
    if (IS_WAVE_CLIENT) return;
    if (computeSession?.id) {
      window.localStorage.setItem(computeSessionStorageKey, computeSession.id);
    }
  }, [computeSession?.id, computeSessionStorageKey]);

  useEffect(() => {
    if (IS_WAVE_CLIENT) return;
    void (async () => {
      try {
        setComputeSkus(await listComputeSkus());
      } catch (err) {
        setError(apiErrorMessage(err));
      }
    })();
  }, []);

  useEffect(() => {
    if (IS_WAVE_CLIENT) return;
    void refreshAutoDLInstances();
    void refreshBillingLedger();
  }, []);

  useEffect(() => {
    void refreshCodeArtsRepos();
  }, []);

  useEffect(() => {
    if (IS_WAVE_CLIENT) return;
    void (async () => {
      try {
        setComputeProviderStatus(await getComputeProviderStatus(form.computeChip));
      } catch (err) {
        setError(apiErrorMessage(err));
      }
    })();
  }, [form.computeChip]);

  useEffect(() => {
    let cancelled = false;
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
  }, []);

  // SSH / Docker 连通性检查（本地 GPU 场景）
  useEffect(() => {
    if (form.provider !== "local_gpu_agent") {
      startTransition(() => setSshStatus(null));
      return;
    }
    let cancelled = false;
    void checkSshConnectivity()
      .then((res) => { if (!cancelled) setSshStatus(res); })
      .catch(() => { if (!cancelled) setSshStatus(null); });
    return () => { cancelled = true; };
  }, [form.provider]);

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
    computeProviderStatus.providers.autodl?.configured === true &&
    (autodlWallet?.available_milli_cny ?? 0) > 0;
  const selectedCloudProviderReady =
    computeProviderStatus?.mode === 'live' &&
    (computeProviderStatus.providers[form.marketProvider]?.configured === true &&
      (form.marketProvider !== "huawei_cloud" ||
        computeProviderStatus.modelarts_project_training_enabled) &&
      (form.marketProvider !== "aliyun_cloud" ||
        computeProviderStatus.aliyun_project_training_enabled));
  const selectedProviderReady =
    form.provider === "local_gpu_agent"
      ? trainingAgentStatus?.configured === true &&
        trainingAgentStatus.online === true
      : selectedCloudProviderReady;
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
      const result = await createPipelineJob(spec);
      setWarnings([...validated.warnings, ...result.warnings]);
      setPipeline(result.pipeline);
      setDryRun(result.dry_run);
      setCreatedJob(result.job);
      if (form.provider !== "local_gpu_agent") {
        await createComputeSessionForSpec(spec, result.job.id);
      }
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  async function refreshAutoDLInstances() {
    setAutoDLInstancesLoading(true);
    try {
      const rows = await listAutoDLInstances();
      setAutoDLInstances(Array.isArray(rows) ? rows : []);
    } catch {
      setAutoDLInstances([]);
    } finally {
      setAutoDLInstancesLoading(false);
    }
  }

  async function refreshBillingLedger() {
    setBillingLedgerLoading(true);
    try {
      const rows = await listBillingLedger(50);
      setBillingLedger(rows);
    } catch {
      setBillingLedger([]);
    } finally {
      setBillingLedgerLoading(false);
    }
  }

  async function handleAutoDLAction(instanceUuid: string, action: "power-on" | "power-off" | "release") {
    if (autodlBusyRef.current) return;
    autodlBusyRef.current = `${instanceUuid}:${action}`;
    try {
      if (action === "power-on") {
        await powerOnAutoDLInstance(instanceUuid);
        toast.success(t("autoDLPowerOnSuccess"));
      } else if (action === "power-off") {
        await powerOffAutoDLInstance(instanceUuid);
        toast.success(t("autoDLPowerOffSuccess"));
      } else {
        await releaseAutoDLInstance(instanceUuid);
        toast.success(t("autoDLReleaseSuccess"));
      }
      await refreshAutoDLInstances();
    } catch (err) {
      toast.error(apiErrorMessage(err));
    } finally {
      autodlBusyRef.current = null;
    }
  }

  async function handleMockGrant() {
    setMockGranting(true);
    try {
      const amountCny = Number(mockGrantAmount);
      if (!Number.isFinite(amountCny) || amountCny <= 0) {
        toast.error(t("mockGrantInvalidAmount"));
        return;
      }
      const key = `grant-${Date.now()}`;
      await grantMockBalanceIdempotent(Math.round(amountCny * 100), key);
      toast.success(t("mockGrantSuccess"));
      await refreshBillingLedger();
    } catch (err) {
      toast.error(apiErrorMessage(err));
    } finally {
      setMockGranting(false);
    }
  }

  async function refreshCodeArtsRepos() {
    setCodeArtsLoading(true);
    try {
      setCodeArtsRepos(await listCodeArtsRepos());
    } catch {
      setCodeArtsRepos([]);
    } finally {
      setCodeArtsLoading(false);
    }
  }

  async function handleCreateCodeArtsBinding() {
    if (!codeArtsRepoUrl.trim()) {
      toast.error("请输入代码仓库地址");
      return;
    }
    setCodeArtsBinding(true);
    try {
      await createCodeArtsBinding({
        name: codeArtsRepoUrl.split("/").pop() ?? "code-repo",
        repo_url: codeArtsRepoUrl.trim(),
        default_branch: codeArtsRepoBranch.trim() || undefined,
        project_id: project?.projectSlug,
      });
      toast.success("代码仓库绑定成功");
      setCodeArtsRepoUrl("");
      setCodeArtsRepoBranch("");
      await refreshCodeArtsRepos();
    } catch (err) {
      toast.error(apiErrorMessage(err));
    } finally {
      setCodeArtsBinding(false);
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
    if (!selectedCloudProviderReady) {
      setError(t("providerNotReady"));
      return;
    }
    if (computeSession && !TERMINAL_JOB_STATUSES.has(computeSession.status)) {
      setError(t("sessionAlreadyRunning"));
      return;
    }
    setBusy("start-compute");
    setError(null);
    try {
      const spec = buildTaskSpec(form);
      let job = createdJob;
      if (!job) {
        const validated = await validateTaskSpec(spec);
        const result = await createPipelineJob(spec);
        setWarnings([...validated.warnings, ...result.warnings]);
        setPipeline(result.pipeline);
        setDryRun(result.dry_run);
        setCreatedJob(result.job);
        job = result.job;
      }
      await createComputeSessionForSpec(spec, job.id);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  async function createComputeSessionForSpec(spec: TaskSpecPayload, jobId: string) {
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
    if (!quote.selected_sku) return;
    if (form.marketProvider === "autodl" && quote.enough_balance === false) {
      throw new Error(t("autodlBalanceInsufficient"));
    }
    if (
      form.marketProvider === "autodl" &&
      !window.confirm(
        t("confirmAutodlCreate", {
          chip: computeChipLabel(form.marketProvider, form.computeChip),
          cost: formatCny(quote.estimated_cost_cents),
          hours: String(quote.max_hours),
        }),
      )
    ) return;
    if (
      form.marketProvider === "huawei_cloud" &&
      !window.confirm(
        t("confirmHuaweiCreate", {
          chip: computeChipLabel(form.marketProvider, form.computeChip),
          cost: formatCny(quote.estimated_cost_cents),
          hours: String(quote.max_hours),
        }),
      )
    ) return;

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
      toast.success(t("huaweiCredentialSaved"));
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
      toast.success(t("huaweiCredentialDeleted"));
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
  return (
    <div
      className={cn(
        "bg-background px-4 py-5 text-foreground md:px-8",
        embedded ? "h-full min-h-0 overflow-auto" : "",
      )}
    >
      <div className="mx-auto flex max-w-7xl flex-col gap-5">
        <PageHeader
          eyebrow={t("eyebrow")}
          title={project ? t("projectTitle", { name: project.projectName }) : t("title")}
          actions={
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                size="default"
                onClick={() => void runDatasetCheck()}
                disabled={busy === "yolo" || !form.datasetPath}
              >
                <i className="fa-solid fa-list-check" />
                {busy === "yolo"
                  ? t("checking")
                  : form.taskType === "classify"
                    ? "校验 ImageFolder"
                    : t("validateYolo")}
              </Button>
              <Button variant="secondary" size="default" onClick={() => { void runPreview(); setPreviewOpen(true); }} disabled={busy === "preview"}>
                <i className="fa-solid fa-diagram-project" />
                {busy === "preview" ? t("generating") : t("previewPipeline")}
              </Button>
              <Button variant="secondary" size="default" onClick={() => { void runDryRun(); setPreviewOpen(true); }} disabled={busy === "dry-run"}>
                <i className="fa-solid fa-terminal" />
                {busy === "dry-run" ? t("generating") : t("dryRun")}
              </Button>
                <Button variant="secondary" size="default" onClick={() => setPreviewOpen(true)}>
                <i className="fa-solid fa-magnifying-glass" />
                {t("preview")}
              </Button>
              <Button
                variant="default"
                size="default"
                onClick={() => void createJobFromSpec()}
                disabled={busy === "create-job" || !selectedProviderReady}
              >
                <i className="fa-solid fa-circle-plus" />
                {busy === "create-job" ? t("creatingJob") : t("createTrainingJob")}
              </Button>
            </div>
          }
        />

        {error ? <StatusBanner tone="error" lines={[error]} /> : null}
        {warnings.length ? <StatusBanner tone="warn" lines={warnings} /> : null}

        <main className="flex flex-col gap-5">
          <section className="flex flex-col gap-4">
            <Panel title={t("savedConfigs")} icon="fa-floppy-disk">
              <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto_auto]">
                <Field label={t("configName")}>
                  <Input
                    placeholder={t("configNamePlaceholder")}
                    value={configName}
                    onChange={(event) => updateSavedConfigsUi({ configName: event.target.value })}
                  />
                </Field>
                <Field label={t("savedConfigs")}>
                  <M3Select
                        className="w-full"
                        value={selectedConfigId}
                    onValueChange={(v) => updateSavedConfigsUi({ selectedConfigId: v })}
                    placeholder={t("noSavedConfig")}
                    options={savedConfigs.map((config) => ({ value: config.id, label: config.name }))}
                  />
                </Field>
                <Button variant="default" size="default" className="self-end" type="button" onClick={saveCurrentConfig}>
                  <i className="fa-solid fa-floppy-disk" />
                  {t("saveConfig")}
                </Button>
                <div className="flex self-end gap-2">
                  <Button
                    variant="secondary"
                    size="default"
                    type="button"
                    onClick={loadSelectedConfig}
                    disabled={!selectedConfigId}
                  >
                    <i className="fa-solid fa-upload" />
                    {t("loadConfig")}
                  </Button>
                  <Button
                    variant="secondary"
                    size="default"
                    type="button"
                    onClick={deleteSelectedConfig}
                    disabled={!selectedConfigId}
                  >
                    <i className="fa-solid fa-trash" />
                    {t("deleteConfig")}
                  </Button>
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
                  <Input
                    value={form.datasetId}
                    onChange={(event) => update({ datasetId: event.target.value })}
                  />
                </Field>
                <Field label={t("datasetVersion")}>
                  {project?.versions?.length ? (
                    <M3Select
                        className="w-full"
                          value={form.datasetVersionId}
                      onValueChange={(v) => update({ datasetVersionId: v })}
                      placeholder={t("noDatasetVersion")}
                      options={(project?.versions ?? []).map((version) => ({
                        value: version.id,
                        label: version.label,
                      }))}
                    />
                  ) : form.marketProvider === "huawei_cloud" ? (
                    <>
                      <span className="text-muted-foreground">
                        {t("huaweiRealBalance")}{" "}
                        {huaweiWallet ? formatMilliCny(huaweiWallet.cash_balance_milli_cny) : "--"}
                      </span>
                      {huaweiWallet ? (
                        <div className="w-full text-xs text-muted-foreground">
                          {t("huaweiBalanceBreakdown", {
                            cash: formatMilliCny(huaweiWallet.cash_balance_milli_cny),
                            bonus: formatMilliCny(huaweiWallet.bonus_balance_milli_cny),
                            credit: formatMilliCny(huaweiWallet.credit_limit_milli_cny),
                            deposit: formatMilliCny(huaweiWallet.deposit_balance_milli_cny),
                          })}
                        </div>
                      ) : null}
                      <div className="w-full text-xs text-muted-foreground">
                        {t("huaweiBalanceSourceNote")}
                      </div>
                      {huaweiWallet && huaweiWallet.debt_milli_cny > 0 ? (
                        <div className="w-full text-xs text-destructive">
                          {t("huaweiDebt")}：{formatMilliCny(huaweiWallet.debt_milli_cny)}
                        </div>
                      ) : null}
                      <div className="flex flex-wrap gap-2">
                        <Button
                          variant="secondary"
                          size="default"
                          type="button"
                          onClick={() => void refreshHuaweiWallet()}
                          disabled={busy === "refresh-huawei-wallet"}
                        >
                          <RefreshCw className="size-4" />
                          {busy === "refresh-huawei-wallet" ? t("refreshingBalance") : t("refreshBalance")}
                        </Button>
                        <Button variant="secondary" size="default" asChild>
                          <a
                            href={huaweiWallet?.recharge_url ?? "https://account.huaweicloud.com/usercenter/"}
                            target="_blank"
                            rel="noreferrer"
                          >
                            <ExternalLink className="size-4" />
                            {t("rechargeAtHuawei")}
                          </a>
                        </Button>
                      </div>
                    </>
                  ) : (
                    <Input
                      placeholder={project?.versionsLoading ? t("versionsLoading") : "v1 / optional"}
                      value={form.datasetVersionId}
                      onChange={(event) => update({ datasetVersionId: event.target.value })}
                    />
                  )}
                </Field>
                <Field label={t("datasetPath")} className="md:col-span-2">
                  <Input
                    value={project && form.taskType !== "classify" ? "使用项目中已完成标注的数据集" : form.datasetPath}
                    readOnly={Boolean(project) && form.taskType !== "classify"}
                    onChange={(event) => update({ datasetPath: event.target.value })}
                  />
                </Field>
                <Field label={t("datasetFormat")}>
                  <M3Select
                        className="w-full"
                        value={form.datasetFormat}
                    onValueChange={(v) =>
                      update({ datasetFormat: v as DatasetFormat })
                    }
                    options={datasetFormats.map((format) => ({
                      value: format,
                      label: format,
                    }))}
                  />
                </Field>
                <div className="rounded-md border border-[var(--outline-variant)] bg-white/[0.02] p-3 text-sm">
                  {renderDatasetCheck(datasetCheck, form.taskType, t)}
                </div>
              </div>
            </Panel>

            <Panel title={t("codeArtsRepos")} icon="fa-code-branch">
              <div className="flex flex-col gap-4">
                <div className="flex flex-wrap items-end gap-2">
                  <Field label={t("codeArtsRepoUrlLabel")} className="min-w-[240px] flex-1">
                    <input
                      type="text"
                      value={codeArtsRepoUrl}
                      onChange={(e) => setCodeArtsRepoUrl(e.target.value)}
                      placeholder="https://git.example.com/org/repo.git"
                      className="h-9 w-full rounded-full border border-[var(--outline-variant)] bg-background px-3 text-sm outline-none focus:border-primary"
                    />
                  </Field>
                  <Field label={t("codeArtsRepoBranchLabel")} className="w-40">
                    <input
                      type="text"
                      value={codeArtsRepoBranch}
                      onChange={(e) => setCodeArtsRepoBranch(e.target.value)}
                      placeholder="main"
                      className="h-9 w-full rounded-full border border-[var(--outline-variant)] bg-background px-3 text-sm outline-none focus:border-primary"
                    />
                  </Field>
                  <Button
                    type="button"
                    variant="default"
                    size="sm"
                    disabled={codeArtsBinding}
                    onClick={() => void handleCreateCodeArtsBinding()}
                  >
                    <i className="fa-solid fa-link text-xs" aria-hidden />
                    {codeArtsBinding ? t("codeArtsBinding") : t("codeArtsBind")}
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => void refreshCodeArtsRepos()}
                    disabled={codeArtsLoading}
                  >
                    <RefreshCw className={cn("size-4", codeArtsLoading && "animate-spin")} aria-hidden />
                    {t("refresh")}
                  </Button>
                </div>
                <div className="flex flex-col gap-1.5">
                  {codeArtsLoading ? (
                    <div className="flex flex-col gap-2">
                      <div className="h-10 animate-pulse rounded-lg bg-[var(--surface-container-high)]" />
                      <div className="h-10 animate-pulse rounded-lg bg-[var(--surface-container-high)]" />
                    </div>
                  ) : codeArtsRepos.length === 0 ? (
                    <p className="py-3 text-center text-sm text-muted-foreground">{t("codeArtsNoRepos")}</p>
                  ) : (
                    codeArtsRepos.map((repo) => (
                      <div
                        key={repo.id}
                        className="flex items-center justify-between gap-2 rounded-lg bg-[var(--surface-container-high)] px-3 py-2 text-sm"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-medium text-foreground">{repo.name}</p>
                          <p className="truncate font-mono text-xs text-muted-foreground">{repo.repo_url}</p>
                        </div>
                        <span className="shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
                          {repo.default_branch}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </Panel>

            <Panel title={t("modelAndTrain")} icon="fa-microchip">
              <div className="grid gap-3 grid-cols-[repeat(auto-fit,minmax(180px,1fr))]">
                <Field label={t("model")}>
                  <M3Select
                        className="w-full"
                        value={form.modelName}
                    onValueChange={(v) => update({ modelName: v, modelCheckpoint: "" })}
                    disabled={loadingTemplates}
                    options={modelOptions.map((model) => ({
                      value: model.name,
                      label: model.label,
                    }))}
                  />
                </Field>
                {form.modelCheckpoint ? (
                  <Field label="模型市场权重">
                    <Input value={form.modelCheckpoint} readOnly />
                  </Field>
                ) : null}
                <Field label={t("epochs")} className="max-w-[200px]">
                  <Input
                    type="number"
                    min={1}
                    value={form.train.epochs}
                    onChange={(event) => updateTrain({ epochs: Number(event.target.value) })}
                  />
                </Field>
                <Field label={t("batch")} className="max-w-[200px]">
                  <M3Select
                        className="w-full"
                        value={String(form.train.batch)}
                    onValueChange={(v) =>
                      updateTrain({
                        batch: v === "auto" ? "auto" : Number(v),
                      })
                    }
                    options={[
                      { value: "auto", label: "auto" },
                      ...[4, 8, 16, 32, 64].map((batch) => ({
                        value: String(batch),
                        label: String(batch),
                      })),
                    ]}
                  />
                </Field>
                <Field label={t("imageSize")} className="max-w-[200px]">
                  <Input
                    type="number"
                    min={32}
                    value={form.train.imgsz}
                    onChange={(event) => updateTrain({ imgsz: Number(event.target.value) })}
                  />
                </Field>
                <Field label={t("optimizer")} className="max-w-[200px]">
                  <Input
                    value={form.train.optimizer}
                    onChange={(event) => updateTrain({ optimizer: event.target.value })}
                  />
                </Field>
                <Field label={t("learningRate")} className="max-w-[200px]">
                  <Input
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
                  <Input
                    value={form.distillTeacher}
                    onChange={(event) => update({ distillTeacher: event.target.value })}
                  />
                </ToggleBox>
                <ToggleBox
                  checked={form.pruneEnabled}
                  title={t("prune")}
                  onChange={(checked) => update({ pruneEnabled: checked })}
                >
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
                  <Input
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
                </ToggleBox>
              </div>
            </Panel>

            <Panel title={t("computeAndExport")} icon="fa-cloud">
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
              <div className="grid gap-3 md:grid-cols-2">
                <Field label={t("marketProvider")}>
                  <M3Select
                        className="w-full"
                        value={form.marketProvider}
                    onValueChange={(v) =>
                      update({ marketProvider: v as ComputeMarketProvider })
                    }
                    options={COMPUTE_MARKET_PROVIDERS.map((provider) => ({
                      value: provider,
                      label: COMPUTE_MARKET_PROVIDER_LABELS[provider],
                    }))}
                  />
                </Field>
                <Field label={t("computeChip")}>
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
                </Field>
                <Field label={t("runtimeImage")}>
                  <M3Select
                        className="w-full"
                        value={form.runtimeImageId}
                    onValueChange={(v) => {
                      const image = AUTODL_IMAGE_ENVIRONMENTS.find(
                        (item) => item.id === v,
                      );
                      update({
                        runtimeImageId: v,
                        runtimeImageLabel: image?.label ?? "",
                      });
                    }}
                    options={AUTODL_IMAGE_ENVIRONMENTS.map((image) => ({
                      value: image.id,
                      label: image.label,
                    }))}
                  />
                </Field>
                <Field label={t("customRuntimeImage")}>
                  <Input
                    disabled={form.runtimeImageId !== "custom"}
                    placeholder="image-xxxxxxxxxx"
                    value={form.customRuntimeImageId}
                    onChange={(event) => update({ customRuntimeImageId: event.target.value })}
                  />
                </Field>
                <Field label={t("provider")}>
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
                </Field>
                <Field label={t("profileId")}>
                  <Input
                    value={form.profileId}
                    onChange={(event) => update({ profileId: event.target.value })}
                  />
                </Field>
                <Field label={t("maxBudget")}>
                  <Input
                    type="number"
                    value={form.maxBudget}
                    onChange={(event) =>
                      update({ maxBudget: event.target.value === "" ? "" : Number(event.target.value) })
                    }
                  />
                </Field>
                <Field label={t("maxHours")}>
                  <Input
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
                  {form.marketProvider === 'autodl' ? (
                    <>
                      <span className="text-muted-foreground">
                        {t("autodlRealBalance")}: {" "}
                        {autodlWallet ? formatMilliCny(autodlWallet.available_milli_cny) : "--"}
                        {autodlWallet?.voucher_balance_milli_cny
                          ? ` / ${t("autodlVoucher")}: ${formatMilliCny(autodlWallet.voucher_balance_milli_cny)}`
                          : ""}
                      </span>
                      {autodlWallet && autodlWallet.available_milli_cny <= 0 ? (
                        <div className="w-full text-xs text-destructive">
                          {t("autodlNegativeBalance")}
                        </div>
                      ) : null}
                      <div className="flex flex-wrap gap-2">
                        <Button
                          variant="secondary"
                          size="default"
                          type="button"
                          onClick={() => void refreshAutoDLWallet()}
                          disabled={busy === 'refresh-autodl-wallet'}
                        >
                          <i className="fa-solid fa-rotate" />
                          {busy === "refresh-autodl-wallet"
                            ? t("refreshingBalance")
                            : t("refreshBalance")}
                        </Button>
                        <Button variant="secondary" size="default" asChild>
                          <a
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
                        </Button>
                      </div>
                    </>
                  ) : form.marketProvider === "huawei_cloud" ? (
                    <>
                      <div className="min-w-0">
                        <div className="text-muted-foreground">
                          {t("huaweiRealBalance")} {huaweiWallet ? formatMilliCny(huaweiWallet.cash_balance_milli_cny) : "--"}
                        </div>
                        {huaweiWallet ? (
                          <div className="mt-1 text-xs text-muted-foreground">
                            {t("huaweiBalanceBreakdown", {
                              cash: formatMilliCny(huaweiWallet.cash_balance_milli_cny),
                              bonus: formatMilliCny(huaweiWallet.bonus_balance_milli_cny),
                              credit: formatMilliCny(huaweiWallet.credit_limit_milli_cny),
                              deposit: formatMilliCny(huaweiWallet.deposit_balance_milli_cny),
                            })}
                          </div>
                        ) : null}
                        <div className="mt-1 text-xs text-muted-foreground">
                          {t("huaweiBalanceSourceNote")}
                        </div>
                        <div className="mt-1 text-xs text-muted-foreground">
                          {huaweiCredential?.configured
                            ? t("huaweiCredentialConfigured", {
                                hint: huaweiCredential.access_key_hint ?? t("serverManaged"),
                              })
                            : t("huaweiCredentialNotConfigured")}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          variant="secondary"
                          size="default"
                          type="button"
                          onClick={() => void refreshHuaweiWallet()}
                          disabled={busy === "refresh-huawei-wallet"}
                        >
                          <i className="fa-solid fa-rotate" />
                          {busy === "refresh-huawei-wallet"
                            ? t("refreshingBalance")
                            : t("refreshBalance")}
                        </Button>
                        <Button
                          variant="secondary"
                          size="default"
                          type="button"
                          onClick={() => setHuaweiCredentialOpen(true)}
                        >
                          <i className="fa-solid fa-key" />
                          {t("configureHuaweiCredential")}
                        </Button>
                        <Button variant="secondary" size="default" asChild>
                          <a
                            href="https://console.huaweicloud.com/modelarts/"
                            target="_blank"
                            rel="noreferrer"
                          >
                            <i className="fa-solid fa-arrow-up-right-from-square" />
                            {t("openCloudConsole")}
                          </a>
                        </Button>
                      </div>
                    </>
                  ) : (
                    <>
                      <span className="text-muted-foreground">
                        {t("cloudBalanceManaged", { provider: COMPUTE_MARKET_PROVIDER_LABELS[form.marketProvider] })}
                      </span>
                      <Button variant="secondary" size="default" asChild>
                        <a
                          href="https://pai.console.aliyun.com/"
                          target="_blank"
                          rel="noreferrer"
                        >
                          <i className="fa-solid fa-arrow-up-right-from-square" />
                          {t("openCloudConsole")}
                        </a>
                      </Button>
                    </>
                  )}
                </div>
                {form.marketProvider === "autodl" && autodlWalletError ? (
                  <div className="mt-2 text-xs text-destructive">{autodlWalletError}</div>
                ) : null}
                {form.marketProvider === "huawei_cloud" && huaweiWalletError ? (
                  <div className="mt-2 text-xs text-destructive">{huaweiWalletError}</div>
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
                {error ? (
                  <div className="mt-2 rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive" role="alert">
                    {error}
                  </div>
                ) : null}
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button
                    variant="secondary"
                    size="default"
                    type="button"
                    onClick={() => void refreshComputeQuote()}
                    disabled={busy === "quote-compute"}
                  >
                    <i className="fa-solid fa-rotate" />
                    {busy === "quote-compute" ? t("quotingCompute") : t("quoteCompute")}
                  </Button>
                  <Button
                    variant="default"
                    size="default"
                    type="button"
                    onClick={() => void startComputeSession()}
                    disabled={
                      busy === "start-compute" ||
                      ["starting", "running"].includes(computeSession?.status ?? "") ||
                      (form.marketProvider === "autodl" && !autodlRealTrainingReady) ||
                      !selectedCloudProviderReady
                    }
                  >
                    <i className="fa-solid fa-power-off" />
                    {busy === "start-compute"
                      ? t("startingCompute")
                      : form.marketProvider === "autodl"
                        ? t("startRealCompute")
                        : t("startCompute")}
                  </Button>
                </div>
              </div>
                </>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                {exportFormats.map((format) => {
                  const active = form.exportFormats.includes(format);
                  return (
                    <label
                      key={format}
                      className={cn(
                        "inline-flex h-9 cursor-pointer items-center gap-2 rounded-full border border-[var(--outline-variant)] px-3 text-sm transition-colors",
                        active && "border-primary bg-primary/10 text-primary",
                      )}
                    >
                      <Checkbox
                        checked={active}
                        onCheckedChange={() => toggleExport(format)}
                      />
                      {EXPORT_LABELS[format]}
                    </label>
                  );
                })}
                <label
                  htmlFor="benchmark-checkbox"
                  className={cn(
                    "inline-flex h-9 cursor-pointer items-center gap-2 rounded-full border border-[var(--outline-variant)] px-3 text-sm transition-colors",
                    form.benchmark && "border-primary bg-primary/10 text-primary",
                  )}
                >
                  <Checkbox
                    id="benchmark-checkbox"
                    checked={form.benchmark}
                    onCheckedChange={(checked) => update({ benchmark: checked === true })}
                  />
                  Benchmark
                </label>
              </div>
            </Panel>
          </section>

          {!IS_WAVE_CLIENT && (
            <Panel title={t("autoDLInstances")} icon="fa-server">
              <div className="mb-3 flex items-center justify-between gap-2">
                <p className="text-sm text-muted-foreground">{t("autoDLInstancesDesc")}</p>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => void refreshAutoDLInstances()}
                  disabled={autoDLInstancesLoading}
                >
                  <RefreshCw className={cn("size-4", autoDLInstancesLoading && "animate-spin")} aria-hidden />
                  {t("refresh")}
                </Button>
              </div>
              {autoDLInstancesLoading ? (
                <div className="flex flex-col gap-2">
                  <div className="h-16 animate-pulse rounded-lg bg-[var(--surface-container-high)]" />
                  <div className="h-16 animate-pulse rounded-lg bg-[var(--surface-container-high)]" />
                </div>
              ) : autoDLInstances.length === 0 ? (
                <p className="py-4 text-center text-sm text-muted-foreground">{t("autoDLNoInstances")}</p>
              ) : (
                <div className="flex flex-col gap-2">
                  {autoDLInstances.map((inst) => {
                    const busyKey = autodlBusyRef.current;
                    const isBusy = busyKey?.startsWith(`${inst.uuid}:`);
                    return (
                      <div
                        key={inst.uuid}
                        className="flex flex-col gap-2 rounded-lg bg-[var(--surface-container-high)] p-3 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-sm font-medium text-foreground">
                              {inst.name ?? inst.uuid}
                            </span>
                            {inst.status ? (
                              <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
                                {inst.status}
                              </span>
                            ) : null}
                          </div>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {[inst.region, inst.gpu_type ? `${inst.gpu_type}${inst.gpu_count ? ` ×${inst.gpu_count}` : ""}` : "", inst.charge_type].filter(Boolean).join(" · ") || inst.uuid}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          {inst.status !== "running" && inst.status !== "on" ? (
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              disabled={Boolean(isBusy)}
                              onClick={() => void handleAutoDLAction(inst.uuid, "power-on")}
                            >
                              <i className="fa-solid fa-play text-xs" aria-hidden />
                              {t("autoDLPowerOn")}
                            </Button>
                          ) : (
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              disabled={Boolean(isBusy)}
                              onClick={() => void handleAutoDLAction(inst.uuid, "power-off")}
                            >
                              <i className="fa-solid fa-pause text-xs" aria-hidden />
                              {t("autoDLPowerOff")}
                            </Button>
                          )}
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="gap-1.5 text-destructive hover:bg-destructive/10 hover:text-destructive"
                            disabled={Boolean(isBusy)}
                            onClick={() => void handleAutoDLAction(inst.uuid, "release")}
                          >
                            <i className="fa-solid fa-trash text-xs" aria-hidden />
                            {t("autoDLRelease")}
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Panel>
          )}

          {!IS_WAVE_CLIENT && (
            <Panel title={t("billingLedger")} icon="fa-coins">
              <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
                <div className="flex items-end gap-2">
                  <Field label={t("mockGrantAmountLabel")} className="w-32">
                    <input
                      type="number"
                      min={1}
                      value={mockGrantAmount}
                      onChange={(e) => setMockGrantAmount(e.target.value)}
                      className="h-9 w-full rounded-full border border-[var(--outline-variant)] bg-background px-3 text-sm outline-none focus:border-primary"
                    />
                  </Field>
                  <Button
                    type="button"
                    variant="default"
                    size="sm"
                    disabled={mockGranting}
                    onClick={() => void handleMockGrant()}
                  >
                    {mockGranting ? t("mockGranting") : t("mockGrant")}
                  </Button>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => void refreshBillingLedger()}
                  disabled={billingLedgerLoading}
                >
                  <RefreshCw className={cn("size-4", billingLedgerLoading && "animate-spin")} aria-hidden />
                  {t("refresh")}
                </Button>
              </div>
              {billingLedgerLoading ? (
                <div className="flex flex-col gap-2">
                  <div className="h-10 animate-pulse rounded-lg bg-[var(--surface-container-high)]" />
                  <div className="h-10 animate-pulse rounded-lg bg-[var(--surface-container-high)]" />
                </div>
              ) : billingLedger.length === 0 ? (
                <p className="py-4 text-center text-sm text-muted-foreground">{t("billingLedgerEmpty")}</p>
              ) : (
                <div className="overflow-hidden rounded-lg border border-white/[0.06]">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-[var(--divider)] bg-[var(--surface-container-high)]">
                        <th className="px-3 py-2 text-left font-medium text-foreground">{t("billingLedgerType")}</th>
                        <th className="px-3 py-2 text-left font-medium text-foreground">{t("billingLedgerAmount")}</th>
                        <th className="px-3 py-2 text-left font-medium text-foreground">{t("billingLedgerBalance")}</th>
                        <th className="px-3 py-2 text-left font-medium text-foreground">{t("billingLedgerTime")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {billingLedger.slice(0, 8).map((entry) => (
                        <tr key={entry.id} className="border-b border-[var(--divider)] last:border-0">
                          <td className="px-3 py-2 text-muted-foreground">
                            {entry.entry_type ?? entry.description ?? "-"}
                            {entry.mock ? (
                              <span className="ml-1.5 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-400">mock</span>
                            ) : null}
                          </td>
                          <td className="px-3 py-2 font-mono text-foreground">
                            {entry.amount_cents != null ? formatCny(entry.amount_cents) : "-"}
                          </td>
                          <td className="px-3 py-2 font-mono text-muted-foreground">
                            {entry.balance_after_cents != null ? formatCny(entry.balance_after_cents) : "-"}
                          </td>
                          <td className="px-3 py-2 text-muted-foreground">
                            {entry.created_at ? new Date(entry.created_at).toLocaleString("zh-CN") : "-"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Panel>
          )}

          <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
            <DialogContent className="max-h-[90vh] max-w-3xl overflow-x-hidden overflow-y-auto [&>*]:min-w-0 sm:max-w-3xl">
              <DialogHeader>
                <DialogTitle>{t("trainingPreview")}</DialogTitle>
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
                    <div className="space-y-2 rounded-md border border-[var(--outline-variant)] p-3 text-xs">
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
                      {createdJob.mode === "local"
                        ? t("localAgentSyncing")
                        : t("syncingCloudStatus", {
                            defaultValue: `正在同步云状态... (${pollingMeta.remoteStatus || createdJob.status}, ${pollingMeta.syncMode || "polling"})`,
                          })}
                    </div>
                  ) : createdJob.mode === "local" && createdJob.status === "succeeded" ? (
                    <div className="rounded-md bg-green-50 px-3 py-2 text-xs text-green-700 dark:bg-green-950 dark:text-green-300">
                      {t("localJobSucceeded")}
                    </div>
                  ) : createdJob.mode === "local" && createdJob.status === "failed" ? (
                    <div className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-950 dark:text-red-300">
                      本机 GPU 训练失败，请查看任务日志。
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
                <Field label="HW_AK">
                  <Input
                    type="password"
                    autoComplete="off"
                    value={huaweiAccessKey}
                    onChange={(event) => setHuaweiAccessKey(event.target.value)}
                    placeholder={huaweiCredential?.access_key_hint ?? "Access Key ID"}
                  />
                </Field>
                <Field label="HW_SK">
                  <Input
                    type="password"
                    autoComplete="new-password"
                    value={huaweiSecretKey}
                    onChange={(event) => setHuaweiSecretKey(event.target.value)}
                    placeholder="Secret Access Key"
                  />
                </Field>
                <div className="flex flex-wrap justify-end gap-2">
                  {huaweiCredential?.source === "user" ? (
                    <Button
                      variant="destructive"
                      type="button"
                      onClick={() => void deleteHuaweiCredentials()}
                      disabled={busy === "delete-huawei-credentials"}
                    >
                      <i className="fa-solid fa-trash" />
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
                    <i className="fa-solid fa-floppy-disk" />
                    {busy === "save-huawei-credentials"
                      ? t("savingHuaweiCredential")
                      : t("saveHuaweiCredential")}
                  </Button>
                </div>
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
    <div className="min-w-0">
      <h2 className="mb-4 flex items-center gap-2 text-base font-semibold">
        <i className={`fa-solid ${icon} text-primary`} />
        {title}
      </h2>
      <section className="rounded-xl border border-white/[0.06] bg-[var(--surface-container)] p-5 shadow-none">
        {children}
      </section>
    </div>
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
        <Checkbox checked={checked} onCheckedChange={onChange} />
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
  const state = readiness.configured ? t("providerReady") : t("providerMissing");
  return `${t("providerReadiness")}: ${readiness.label} / ${state}`;
}

function renderDatasetCheck(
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
  const artifacts = readComputeArtifacts(training.artifacts);
  return {
    stage: typeof training.stage === "string" ? training.stage : undefined,
    message: typeof training.message === "string" ? training.message : undefined,
    logTail: typeof training.log_tail === "string" ? training.log_tail : undefined,
    artifacts,
  };
}

function syncJobWithComputeSession(
  job: JobItem | null,
  session: ComputeSession,
): JobItem | null {
  if (!job || job.id !== session.job_id) return job;
  return {
    ...job,
    mode: "cloud",
    status: jobStatusFromComputeSession(session.status),
    remote_job_id: session.instance_id,
    accelerator: session.sku_id,
  };
}

function jobStatusFromComputeSession(status: string): JobItem["status"] {
  if (status === "succeeded" || status === "failed" || status === "stopped") {
    return status;
  }
  if (status === "running" || status === "stopping") return "running";
  return "queued";
}


const tile =
  "flex min-h-28 flex-col gap-2 rounded-xl border border-white/[0.06] bg-[var(--surface-container)] p-3 text-left shadow-none transition-colors hover:border-white/[0.12]";
const selectedTile =
  "flex min-h-28 flex-col gap-2 rounded-xl border border-primary bg-primary/10 p-3 text-left shadow-none transition";
const artifactClass =
  "rounded-md bg-[var(--surface-container-high)] px-2 py-1 text-[11px] text-muted-foreground";
