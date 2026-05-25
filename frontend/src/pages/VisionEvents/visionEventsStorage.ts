import { getActiveWorkspaceId } from "@/components/shell/workspaceActiveStorage";

export type VisionUseCase = {
  id: string;
  name: string;
  createdAt: string;
  eventCount: number;
  deviceCount: number;
  lastEventAt: string | null;
  archived: boolean;
};

function storageKey(): string {
  const ws = getActiveWorkspaceId();
  return `wave:vision-use-cases:${ws ?? "default"}`;
}

function readAll(): VisionUseCase[] {
  try {
    const raw = localStorage.getItem(storageKey());
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (row): row is VisionUseCase =>
        typeof row === "object" &&
        row !== null &&
        typeof (row as VisionUseCase).id === "string" &&
        typeof (row as VisionUseCase).name === "string",
    );
  } catch {
    return [];
  }
}

function writeAll(rows: VisionUseCase[]): void {
  try {
    localStorage.setItem(storageKey(), JSON.stringify(rows));
  } catch {
    /* ignore */
  }
}

export function getVisionUseCase(id: string): VisionUseCase | null {
  return readAll().find((r) => r.id === id) ?? null;
}

export function listVisionUseCases(options?: { includeArchived?: boolean }): VisionUseCase[] {
  const rows = readAll();
  const sorted = [...rows].sort(
    (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
  );
  if (options?.includeArchived) return sorted;
  return sorted.filter((r) => !r.archived);
}

export function createVisionUseCase(name: string): VisionUseCase {
  const trimmed = name.trim();
  const row: VisionUseCase = {
    id: crypto.randomUUID(),
    name: trimmed,
    createdAt: new Date().toISOString(),
    eventCount: 0,
    deviceCount: 0,
    lastEventAt: null,
    archived: false,
  };
  writeAll([row, ...readAll()]);
  return row;
}

export function archiveVisionUseCase(id: string): void {
  writeAll(
    readAll().map((r) => (r.id === id ? { ...r, archived: true } : r)),
  );
}

export function unarchiveVisionUseCase(id: string): void {
  writeAll(
    readAll().map((r) => (r.id === id ? { ...r, archived: false } : r)),
  );
}

export function deleteVisionUseCase(id: string): void {
  writeAll(readAll().filter((r) => r.id !== id));
}

export function eventTypesLabel(row: VisionUseCase): string {
  if (row.eventCount === 0) return "尚未收到事件";
  return "—";
}
