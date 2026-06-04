import type { StepField } from "../registry/types";
import { stepFieldHintSuggestsBindableRef } from "./workflowFieldHints";

/** 字段名 → 可绑定的上游 output / workflow input 名称 */
export const VALUE_FIELD_OUTPUT_ALIASES: Record<string, string[]> = {
  project_id: ["dataset", "project_id", "text", "output", "payload"],
  stream_url: ["text", "output", "frames", "stream_url"],
  endpoint: ["text", "output", "payload", "endpoint_url", "url"],
  dataset_ref: ["dataset", "images", "dataset_ref"],
  test_dataset_ref: ["dataset", "test_dataset_ref", "dataset_ref", "images"],
  training_job_ref: ["training_job", "model_id", "inference_id", "output"],
  artifact_ref: ["model_id", "inference_id", "artifact_ref", "artifact_path", "artifact_url"],
  artifact_path: ["artifact_path", "artifact_url", "model_id", "output"],
  artifact_url: ["artifact_url", "artifact_path", "endpoint_url", "url", "text", "output"],
  source_path: ["images", "image", "dataset", "text", "output", "payload"],
  webhook_url: ["endpoint_url", "url", "text", "output", "payload"],
  url: ["url", "endpoint_url", "text", "output", "payload"],
  api_url: ["url", "endpoint_url", "text", "output"],
  base_url: ["url", "endpoint_url", "text", "output"],
  file_path: ["artifact_path", "images", "text", "output", "payload"],
  folder_path: ["dataset", "images", "text", "output"],
};

const BINDABLE_TEXT_FIELD_NAMES = new Set([
  "project_id",
  "stream_url",
  "endpoint",
  "dataset_ref",
  "test_dataset_ref",
  "training_job_ref",
  "artifact_ref",
  "artifact_path",
  "artifact_url",
  "source_path",
  "webhook_url",
  "url",
  "api_url",
  "base_url",
  "file_path",
  "folder_path",
]);

const BINDABLE_NAME_SUFFIXES = ["_ref", "_url", "_path", "_endpoint", "_uri"];

function isPathUrlOrRefTextField(field: Extract<StepField, { kind: "text" }>): boolean {
  const name = field.name.toLowerCase();
  if (BINDABLE_TEXT_FIELD_NAMES.has(name)) return true;
  if (BINDABLE_NAME_SUFFIXES.some((s) => name.endsWith(s))) return true;
  const ph = field.placeholder ?? "";
  if (/^https?:\/\//i.test(ph) || /^rtsp:\/\//i.test(ph) || /^wss?:\/\//i.test(ph)) return true;
  if (ph.startsWith("/") || ph.includes("://")) return true;
  if (stepFieldHintSuggestsBindableRef(field)) {
    return true;
  }
  return false;
}

export function isPortBindableField(field: StepField): field is StepField & { name: string } {
  if (field.kind === "image_ref" || field.kind === "value_ref") return true;
  if (field.kind === "text") return isPathUrlOrRefTextField(field);
  return false;
}

export function isWorkflowInputCompatibleWithField(inputName: string, field: StepField): boolean {
  if (!isPortBindableField(field)) return false;
  if (field.kind === "image_ref") {
    const allowed = VALUE_FIELD_OUTPUT_ALIASES[field.name] ?? [field.name];
    return allowed.includes(inputName) || inputName === "image" || inputName === field.name;
  }
  const aliases = VALUE_FIELD_OUTPUT_ALIASES[field.name] ?? [field.name];
  return aliases.includes(inputName);
}
