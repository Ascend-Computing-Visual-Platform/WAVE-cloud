import { api, resolveApiBase, unwrapApi } from "@/api/client";

export type DeploymentStatus = "running" | "stopped";

export type DeploymentService = {
  id: string;
  name: string;
  model_id: string;
  model_filename?: string | null;
  status: DeploymentStatus;
  endpoint_path: string;
  runtime: string;
  confidence_threshold: number;
  request_count: number;
  last_request_at?: string | null;
  last_error?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  started_at?: string | null;
  stopped_at?: string | null;
};

export type DeploymentCredential = DeploymentService & { api_key: string };

export type DeploymentHealth = {
  service_id: string;
  model_id: string;
  status: DeploymentStatus;
  ready: boolean;
  detail?: string | null;
  runtime?: string;
  input_shape?: Array<number | string | null>;
  output_shapes?: Array<Array<number | string | null>>;
  storage?: string;
  latency_ms?: number;
};

export type DeploymentPrediction = {
  class_id: number;
  class_name: string;
  confidence: number;
  bbox: { x: number; y: number; width: number; height: number } | null;
};

export type DeploymentInferenceResult = {
  service_id: string;
  model_id: string;
  predictions: DeploymentPrediction[];
  image: { width: number; height: number };
  runtime: string;
  latency_ms: number;
  output_shape: number[];
};

type DeployKey = {
  id: string;
  service_id?: string | null;
  label: string;
  key_prefix: string;
  api_key?: string;
  key?: string;
};

export async function listDeployKeys(): Promise<DeployKey[]> {
  return unwrapApi(api.get("/deploy/keys"));
}

export async function createDeployKey(): Promise<DeployKey & { key: string }> {
  const result = await unwrapApi<DeployKey & { api_key: string }>(
    api.post("/deploy/keys", { label: "Default" }),
  );
  return { ...result, key: result.api_key };
}

export async function listDeploymentServices(): Promise<DeploymentService[]> {
  return unwrapApi(api.get("/deploy/services"));
}

export async function getDeploymentServiceHealth(id: string): Promise<DeploymentHealth> {
  return unwrapApi(api.get(`/deploy/services/${id}/health`));
}

export async function createDeploymentService(input: {
  model_id: string;
  name: string;
  confidence_threshold?: number;
}): Promise<DeploymentCredential> {
  return unwrapApi(api.post("/deploy/services", input));
}

export async function stopDeploymentService(id: string): Promise<DeploymentService> {
  return unwrapApi(api.post(`/deploy/services/${id}/stop`));
}

export async function startDeploymentService(id: string): Promise<DeploymentService> {
  return unwrapApi(api.post(`/deploy/services/${id}/start`));
}

export async function restartDeploymentService(id: string): Promise<DeploymentService> {
  return unwrapApi(api.post(`/deploy/services/${id}/restart`));
}

export async function deleteDeploymentService(id: string): Promise<{ id: string; deleted: boolean }> {
  return unwrapApi(api.delete(`/deploy/services/${id}`));
}

export async function rotateDeploymentKey(
  id: string,
): Promise<{ id: string; api_key: string; key_prefix: string }> {
  return unwrapApi(api.post(`/deploy/services/${id}/rotate-key`));
}

export async function testDeploymentService(
  id: string,
  file: File,
): Promise<DeploymentInferenceResult> {
  const form = new FormData();
  form.append("file", file);
  return unwrapApi(api.post(`/deploy/services/${id}/test-inference`, form));
}

export function deploymentEndpointUrl(service: DeploymentService): string {
  const base = resolveApiBase();
  if (base.startsWith("http")) return new URL(service.endpoint_path, base).toString();
  return `${window.location.origin}${service.endpoint_path}`;
}

export type ModelInferenceResult = Omit<DeploymentInferenceResult, "service_id">;

export async function runInference(
  file: File,
  modelId?: string,
  confidenceThreshold = 0.25,
): Promise<ModelInferenceResult> {
  const form = new FormData();
  form.append("file", file);
  return unwrapApi(
    api.post("/deploy/inference", form, {
      params: {
        ...(modelId ? { model_id: modelId } : {}),
        confidence_threshold: confidenceThreshold,
      },
    }),
  );
}

export async function runDatasetImageInference(
  imageId: string,
  modelId?: string,
  confidenceThreshold = 0.25,
): Promise<ModelInferenceResult> {
  return unwrapApi(
    api.post("/deploy/inference", undefined, {
      params: {
        image_id: imageId,
        ...(modelId ? { model_id: modelId } : {}),
        confidence_threshold: confidenceThreshold,
      },
    }),
  );
}

// ---------------------------------------------------------------------------
// 云部署合约 / 单服务详情 / API-Key 推理（接口层对齐）
// ---------------------------------------------------------------------------

export async function getCloudStatus() {
  return unwrapApi(api.get("/deploy/cloud/status"));
}

export type CloudStsRequest = {
  purpose?: string;
  job_id?: string | null;
  expires_seconds?: number;
};

export async function createCloudStsContract(req: CloudStsRequest = {}) {
  return unwrapApi(api.post("/deploy/cloud/sts", req));
}

export async function listModelArtsJobsContract() {
  return unwrapApi(api.get("/deploy/cloud/modelarts/jobs"));
}

export type ModelArtsTrainingRequest = {
  job_id?: string | null;
  name?: string | null;
  image_uri?: string | null;
  code_dir?: string | null;
  boot_file?: string | null;
  obs_output_dir?: string | null;
  spec_id?: string | null;
  hyperparameters?: Record<string, unknown> | null;
};

export async function createModelArtsJobContract(req: ModelArtsTrainingRequest = {}) {
  return unwrapApi(api.post("/deploy/cloud/modelarts/jobs", req));
}

export async function getSwrImageMetadata(params?: { repository?: string; tag?: string }) {
  return unwrapApi(api.get("/deploy/cloud/swr/images", { params }));
}

export type FunctionGraphTriggerRequest = {
  event_type?: string;
  job_id?: string | null;
  payload?: Record<string, unknown> | null;
};

export async function createFunctionGraphTriggerContract(req: FunctionGraphTriggerRequest = {}) {
  return unwrapApi(api.post("/deploy/cloud/functiongraph/triggers", req));
}

export async function getDeploymentService(serviceId: string): Promise<DeploymentService> {
  return unwrapApi(api.get(`/deploy/services/${serviceId}`));
}

/** 公开推理端点：使用 X-API-Key 认证（非 JWT），供第三方调用 */
export async function runServiceInference(serviceId: string, file: Blob, apiKey: string) {
  const fd = new FormData();
  fd.append("file", file);
  return unwrapApi(
    api.post(`/deploy/inference/${serviceId}`, fd, {
      headers: { "X-API-Key": apiKey, "Content-Type": "multipart/form-data" },
    }),
  );
}

export async function deleteDeploymentKey(keyId: string) {
  return unwrapApi(api.delete(`/deploy/keys/${encodeURIComponent(keyId)}`));
}
