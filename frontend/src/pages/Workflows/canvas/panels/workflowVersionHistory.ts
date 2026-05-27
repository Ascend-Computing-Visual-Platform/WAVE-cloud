import { getSessionUsername } from "@/lib/sessionUser";
import { loadStoredJson, saveStoredJson } from "@/lib/jsonStorage";

export type WorkflowVersionEntry = {
  id: string;
  label: string;
  savedAt: string;
  savedBy: string;
  snapshot: string;
};

const STORAGE_PREFIX = "wave-workflow-versions:";
export const WORKFLOW_HISTORY_VISIBLE_LIMIT = 3;

function storageKey(slug: string) {
  return `${STORAGE_PREFIX}${slug}`;
}

function parseWorkflowVersions(value: unknown): WorkflowVersionEntry[] | null {
  if (!Array.isArray(value)) return null;
  return value as WorkflowVersionEntry[];
}

export function getWorkflowVersions(slug: string): WorkflowVersionEntry[] {
  return loadStoredJson(storageKey(slug), parseWorkflowVersions) ?? [];
}

function writeWorkflowVersions(slug: string, entries: WorkflowVersionEntry[]) {
  saveStoredJson(storageKey(slug), entries);
}

export function appendWorkflowVersion(
  slug: string,
  entry: Omit<WorkflowVersionEntry, "id">,
): WorkflowVersionEntry {
  const saved: WorkflowVersionEntry = {
    ...entry,
    id: crypto.randomUUID(),
  };
  const prev = getWorkflowVersions(slug);
  const next = [saved, ...prev].slice(0, 50);
  writeWorkflowVersions(slug, next);
  return saved;
}

export function deleteWorkflowVersion(slug: string, id: string) {
  writeWorkflowVersions(
    slug,
    getWorkflowVersions(slug).filter((v) => v.id !== id),
  );
}

export function getSavedByLabel(): string {
  const email = localStorage.getItem("user_email");
  if (email) return email;
  return getSessionUsername("Unknown");
}

export function formatDraftSavedTitle(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Draft saved";
  return `Draft saved on ${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()}`;
}

export function formatDraftSavedDetail(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const y = d.getFullYear();
  const m = d.getMonth() + 1;
  const day = d.getDate();
  const h = String(d.getHours()).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  const s = String(d.getSeconds()).padStart(2, "0");
  return `${y}/${m}/${day} ${h}:${min}:${s}`;
}
