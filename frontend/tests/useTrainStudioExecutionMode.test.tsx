import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TaskSpecPayload } from "@/types/taskSpec";

const trainApi = vi.hoisted(() => ({
  createComputeSession: vi.fn(),
  createPipelineJob: vi.fn(),
  generateDryRun: vi.fn(),
  getAutoDLWalletBalance: vi.fn(),
  getComputeArtifactDownloadUrl: vi.fn(),
  getComputeProviderStatus: vi.fn(),
  getComputeSession: vi.fn(),
  getHuaweiCredentialConfiguration: vi.fn(),
  getHuaweiWalletBalance: vi.fn(),
  listComputeSkus: vi.fn(),
  listTaskTemplates: vi.fn(),
  powerOffComputeSession: vi.fn(),
  previewPipeline: vi.fn(),
  quoteCompute: vi.fn(),
  refreshJobStatus: vi.fn(),
  releaseComputeSession: vi.fn(),
  saveHuaweiCredentialConfiguration: vi.fn(),
  deleteHuaweiCredentialConfiguration: vi.fn(),
  validateTaskSpec: vi.fn(),
  validateTrainingDataset: vi.fn(),
}));

const jobsApi = vi.hoisted(() => ({
  getJob: vi.fn(),
  getTrainingAgentStatus: vi.fn(),
  patchJob: vi.fn(),
}));

vi.mock("@/api/trainStudio", () => trainApi);
vi.mock("@/api/jobs", () => jobsApi);
vi.mock("react-i18next", () => ({
  initReactI18next: {
    type: "3rdParty",
    init: () => undefined,
  },
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

import { useTrainStudio } from "@/pages/TrainStudio/useTrainStudio";

const job = {
  id: "job-1",
  name: "test training",
  status: "queued",
  mode: "cloud",
  updated_at: new Date().toISOString(),
};

const pipeline = { provider: "huawei_modelarts", steps: [] };
const dryRun = { provider: "huawei_modelarts", command: "train", commands: [] };
const quote = {
  selected_sku: {
    id: "autodl-rtx-4090",
    provider: "autodl",
    provider_label: "AutoDL",
    chip: "RTX 4090",
    gpu_memory_gb: 48,
    cpu_cores: 8,
    memory_gb: 32,
    system_disk_gb: 30,
    data_disk_gb: 50,
    region: "auto",
    image: "pytorch",
    price_cents_per_hour: 220,
    available_count: 1,
    enabled: true,
    mock_price: true,
    currency: "CNY",
    notes: [],
  },
  alternatives: [],
  runtime_plan: {
    min_vram_gb: 8,
    recommended_vram_gb: 12,
    cpu_cores: 4,
    memory_gb: 16,
    system_disk_gb: 30,
    data_disk_gb: 50,
    image: "pytorch",
    reason: [],
  },
  estimated_cost_cents: 220,
  currency: "CNY",
  max_hours: 1,
  enough_balance: true,
  warnings: [],
};

describe("useTrainStudio execution mode", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    trainApi.listTaskTemplates.mockResolvedValue([]);
    jobsApi.getTrainingAgentStatus.mockResolvedValue({
      provider: "local_gpu_agent",
      configured: true,
      online: true,
      runner_id: "runner-local",
      last_seen: new Date().toISOString(),
      age_seconds: 0,
      capabilities: null,
    });
    trainApi.listComputeSkus.mockResolvedValue([quote.selected_sku]);
    trainApi.getComputeProviderStatus.mockResolvedValue({
      mode: "live",
      autodl_real_create_enabled: true,
      autodl_project_training_enabled: true,
      modelarts_project_training_enabled: true,
      aliyun_project_training_enabled: true,
      providers: {
        autodl: { configured: true },
        huawei_cloud: { configured: true },
        aliyun_cloud: { configured: true },
      },
    });
    trainApi.getAutoDLWalletBalance.mockResolvedValue({
      currency: "CNY",
      cash_balance_milli_cny: 100_000,
      voucher_balance_milli_cny: 0,
      available_milli_cny: 100_000,
      accumulate_milli_cny: 100_000,
      source: "autodl",
      recharge_url: "https://example.test",
    });
    trainApi.validateTaskSpec.mockImplementation((spec: TaskSpecPayload) =>
      Promise.resolve({
        valid: true,
        task_spec: spec,
        warnings: [],
      }),
    );
    trainApi.quoteCompute.mockResolvedValue(quote);
    trainApi.createPipelineJob.mockResolvedValue({
      job,
      pipeline,
      dry_run: dryRun,
      warnings: [],
      remote_job_id: null,
      accelerator: null,
      idempotent_replay: false,
    });
    trainApi.createComputeSession.mockResolvedValue({
      id: "session-1",
      provider: "autodl",
      sku_id: "autodl-rtx-4090",
      chip: "RTX 4090",
      status: "succeeded",
      instance_id: "pro-1",
      job_id: "job-1",
      max_hours: 1,
      price_cents_per_hour: 220,
      estimated_hold_cents: 220,
      actual_cost_cents: 100,
      runtime_plan: quote.runtime_plan,
      provider_payload: {},
      created_at: new Date().toISOString(),
      started_at: null,
      stopped_at: null,
    });
  });

  it("creates a local job without requesting a cloud quote", async () => {
    const { result } = renderHook(() => useTrainStudio({}));
    await waitFor(() => expect(result.current.selectedProviderReady).toBe(true));

    await act(async () => result.current.createJobFromSpec());

    expect(trainApi.quoteCompute).not.toHaveBeenCalled();
    expect(trainApi.createPipelineJob).toHaveBeenCalledOnce();
    const createdSpec = trainApi.createPipelineJob.mock.calls[0]?.[0] as TaskSpecPayload;
    expect(createdSpec.execution_mode).toBe("local");
    expect(trainApi.createComputeSession).not.toHaveBeenCalled();
  });

  it("blocks local job creation when the agent reports an unusable CUDA environment", async () => {
    jobsApi.getTrainingAgentStatus.mockResolvedValue({
      provider: "local_gpu_agent",
      configured: true,
      online: true,
      runner_id: "runner-local",
      last_seen: new Date().toISOString(),
      age_seconds: 0,
      capabilities: {
        ready: false,
        platform: "windows",
        python_version: "3.11.9",
        python_executable: "python.exe",
        training_python_ready: true,
        gpu_available: true,
        gpu_name: "RTX 4090",
        gpu_memory_mb: 24564,
        driver_version: "560.01",
        cuda_available: false,
        cuda_version: null,
        packages: { torch: true },
        issues: ["PyTorch 无法使用 CUDA"],
      },
    });

    const { result } = renderHook(() => useTrainStudio({}));
    await waitFor(() => expect(result.current.trainingAgentStatus).not.toBeNull());

    expect(result.current.selectedProviderReady).toBe(false);
    expect(result.current.providerUnreadyReason).toBe("PyTorch 无法使用 CUDA");
    await act(async () => result.current.createJobFromSpec());
    expect(trainApi.createPipelineJob).not.toHaveBeenCalled();
  });

  it("does not create a job when cloud cost confirmation is cancelled", async () => {
    const { result } = renderHook(() => useTrainStudio({}));
    act(() => result.current.setTrainingExecutionMode("cloud"));
    await waitFor(() => expect(result.current.selectedProviderReady).toBe(true));
    vi.spyOn(window, "confirm").mockReturnValueOnce(false);

    await act(async () => result.current.createJobFromSpec());

    expect(trainApi.quoteCompute).toHaveBeenCalledOnce();
    expect(trainApi.createPipelineJob).not.toHaveBeenCalled();
    expect(trainApi.createComputeSession).not.toHaveBeenCalled();
  });

  it("creates the TrainingJob before the cloud ComputeSession", async () => {
    const { result } = renderHook(() => useTrainStudio({}));
    act(() => result.current.setTrainingExecutionMode("cloud"));
    await waitFor(() => expect(result.current.selectedProviderReady).toBe(true));
    vi.spyOn(window, "confirm").mockReturnValueOnce(true);

    await act(async () => result.current.createJobFromSpec());

    expect(trainApi.createPipelineJob).toHaveBeenCalledOnce();
    expect(trainApi.createComputeSession).toHaveBeenCalledOnce();
    expect(trainApi.createPipelineJob.mock.invocationCallOrder[0]).toBeLessThan(
      trainApi.createComputeSession.mock.invocationCallOrder[0]!,
    );
  });
});
