export const WORKFLOW_INPUT_REF_MIME = "application/x-wave-workflow-input-ref";
export const WORKFLOW_OUTPUT_REF_MIME = "application/x-wave-workflow-output-ref";
export const WORKFLOW_OUTPUT_FIELD_INDEX_MIME =
  "application/x-wave-workflow-output-field-index";

export function setWorkflowInputRefDragData(event: DragEvent, ref: string): void {
  if (!event.dataTransfer) return;
  event.dataTransfer.setData(WORKFLOW_INPUT_REF_MIME, ref);
  event.dataTransfer.setData("text/plain", ref);
  event.dataTransfer.effectAllowed = "copy";
}

export function setWorkflowOutputRefDragData(event: DragEvent, ref: string): void {
  if (!event.dataTransfer) return;
  const normalized = normalizeWorkflowPortRef(ref);
  event.dataTransfer.setData(WORKFLOW_OUTPUT_REF_MIME, normalized);
  event.dataTransfer.setData(WORKFLOW_INPUT_REF_MIME, normalized);
  event.dataTransfer.setData("text/plain", normalized);
  event.dataTransfer.effectAllowed = "copy";
}

/** Normalize step output refs to `$steps.<slug>.<port>`. */
export function normalizeWorkflowPortRef(ref: string): string {
  const trimmed = ref.trim();
  if (!trimmed) return trimmed;
  if (trimmed.startsWith("$")) return trimmed;
  if (trimmed.startsWith("steps.")) return `$${trimmed}`;
  return trimmed;
}

/** Accepts $inputs.*, $steps.*.<port>, and $field.* drag payloads. */
export function readWorkflowInputRefFromDragEvent(event: DragEvent): string | null {
  if (!event.dataTransfer) return null;
  const ref =
    event.dataTransfer.getData(WORKFLOW_OUTPUT_REF_MIME) ||
    event.dataTransfer.getData(WORKFLOW_INPUT_REF_MIME) ||
    event.dataTransfer.getData("text/plain");
  const trimmed = normalizeWorkflowPortRef(ref);
  if (!trimmed) return null;
  if (trimmed.startsWith("$inputs.") || trimmed.startsWith("$field.")) return trimmed;
  if (trimmed.startsWith("$steps.")) return trimmed;
  return null;
}
