import { createClientId } from "@/lib/id";
import { getSessionUsername } from "@/lib/sessionUser";
import { getApiStoredValueOr, setApiStoredValue, hydrateApiStoredValue } from "@/lib/apiStorage";

export type WorkflowVersionEntry = {
  id: string;
  label: string;
  savedAt: string;
  savedBy: string;
  snapshot: string;
};

const STORAGE_PREFIX = "workflow.versions:";
export const WORKFLOW_HISTORY_VISIBLE_LIMIT = 3;

function prefKey(slug: string) {
  return `${STORAGE_PREFIX}${slug}`;
}

function isValidVersionArray(value: unknown): value is WorkflowVersionEntry[] {
  return Array.isArray(value);
}

/** Hydrate workflow versions from backend (call once on workflow load). */
export function hydrateWorkflowVersions(slug: string): Promise<WorkflowVersionEntry[] | null> {
  return hydrateApiStoredValue<WorkflowVersionEntry[]>(prefKey(slug), (v) =>
    isValidVersionArray(v) ? v : null,
  );
}

export function getWorkflowVersions(slug: string): WorkflowVersionEntry[] {
  return getApiStoredValueOr<WorkflowVersionEntry[]>(prefKey(slug), []);
}

function writeWorkflowVersions(slug: string, entries: WorkflowVersionEntry[]) {
  setApiStoredValue(prefKey(slug), entries);
}

export function appendWorkflowVersion(
  slug: string,
  entry: Omit<WorkflowVersionEntry, "id">,
): WorkflowVersionEntry {
  const saved: WorkflowVersionEntry = {
    ...entry,
    id: createClientId(),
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
