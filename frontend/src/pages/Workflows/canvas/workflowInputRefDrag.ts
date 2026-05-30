export const WORKFLOW_INPUT_REF_MIME = "application/x-wave-workflow-input-ref";

export function setWorkflowInputRefDragData(event: DragEvent, ref: string): void {
  if (!event.dataTransfer) return;
  event.dataTransfer.setData(WORKFLOW_INPUT_REF_MIME, ref);
  event.dataTransfer.setData("text/plain", ref);
  event.dataTransfer.effectAllowed = "copy";
}

export function readWorkflowInputRefFromDragEvent(event: DragEvent): string | null {
  if (!event.dataTransfer) return null;
  const ref =
    event.dataTransfer.getData(WORKFLOW_INPUT_REF_MIME) ||
    event.dataTransfer.getData("text/plain");
  const trimmed = ref.trim();
  return trimmed.startsWith("$") ? trimmed : null;
}
