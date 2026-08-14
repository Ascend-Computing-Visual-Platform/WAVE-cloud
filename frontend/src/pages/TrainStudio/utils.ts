import type { ComputeSession } from "@/types/taskSpec";
import type { JobItem } from "@/types/api";
import type { ComputeChip, ComputeMarketProvider, ComputeSku } from "@/types/taskSpec";
import { readComputeArtifacts } from "./computeTrainingArtifacts";
import type { ComputeTrainingView } from "./types";

export function formatCny(cents: number): string {
  return `¥${(cents / 100).toFixed(2)}`;
}

export function formatMilliCny(milliCny: number): string {
  return `¥${(milliCny / 1000).toFixed(2)}`;
}

export function labelForStep(n: number): string {
  return [
    "Config",
    "TaskType",
    "Dataset",
    "ModelTrain",
    "Compression",
    "Compute",
    "Export",
    "Review",
  ][n - 1] ?? "";
}

export function computeInventoryLabel(
  skus: ComputeSku[],
  provider: ComputeMarketProvider,
  chip: ComputeChip,
): string {
  const sku = skus.find((item) => item.provider === provider && item.chip === chip);
  if (!sku) return "--";
  return `${sku.available_count} / ${formatCny(sku.price_cents_per_hour)}/h / ${sku.gpu_memory_gb}GB`;
}

export function syncJobWithComputeSession(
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

export function jobStatusFromComputeSession(status: string): JobItem["status"] {
  if (status === "succeeded" || status === "failed" || status === "stopped") {
    return status;
  }
  if (status === "running" || status === "stopping") return "running";
  return "queued";
}

export function readComputeTraining(session: ComputeSession | null): ComputeTrainingView | null {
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
