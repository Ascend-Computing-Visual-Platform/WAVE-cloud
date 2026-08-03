import { api, unwrapApi } from "@/api/client";

/**
 * 本地执行器（executor）接口。
 * 注：这些端点当前可能由执行器/Agent 运行时调用（非 Web 前端 UI 直接使用），
 * 此处提供客户端封装以保持前后端接口层对齐。
 */

export type ExecutorDevice = {
  id: string;
  name: string;
  hostname?: string | null;
  platform?: string | null;
  capabilities: string[];
  tags: string[];
  status?: string;
  last_heartbeat?: string | null;
};

export type GpuDevice = {
  device_name: string;
  gpus: unknown[];
};

export async function registerExecutor(body: {
  name?: string;
  hostname?: string;
  platform?: string;
  python_version?: string;
  capabilities?: string[];
  tags?: string[];
}) {
  return unwrapApi(api.post("/register", body));
}

export async function executorHeartbeat(
  executorName: string,
  body?: { capabilities?: string[]; gpu_info?: GpuDevice[] },
) {
  return unwrapApi(
    api.post("/heartbeat", body ?? {}, {
      headers: { "X-Executor-Name": executorName },
    }),
  );
}

export async function executorPoll() {
  return unwrapApi(api.post("/poll"));
}

export async function executorResult(body: {
  command_id: string;
  status?: string;
  exit_code?: number;
  stdout?: string;
  stderr?: string;
}) {
  return unwrapApi(api.post("/result", body));
}

export async function listDevices(): Promise<ExecutorDevice[]> {
  return unwrapApi(api.get("/devices"));
}

export async function getGpuInfo(): Promise<GpuDevice[]> {
  return unwrapApi(api.get("/gpu-info"));
}

export async function executorHealth() {
  return unwrapApi(api.get("/health"));
}
