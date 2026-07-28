import { deletePreference, getPreference, updatePreference } from "@/api/preferences";
import type { ProjectVersionItem } from "@/types/api";

/** 向导草稿配置 — 浏览器刷新后可恢复 */
export type VersionWizardDraft = {
  versionName: string;
  versionNotes: string;
  trainPct: number;
  validPct: number;
  preprocessingSteps: Record<string, unknown>[];
  augmentationSteps: Record<string, unknown>[];
  confirmedSteps: string[];
};

export type ProjectVersionState = {
  versions: ProjectVersionItem[];
  /** 当前选中的版本 ID */
  selectedVersionId: string | null;
  /** 是否显示创建向导 */
  showWizard: boolean;
  /** 向导草稿（持久化到后端 UserPreference） */
  draft: VersionWizardDraft | null;
  /** 是否正在从服务器加载 */
  loading: boolean;
};

const EMPTY_STATE: ProjectVersionState = {
  versions: [],
  selectedVersionId: null,
  showWizard: false,
  draft: null,
  loading: false,
};

// ---- 全局 store ----
const store = new Map<string, ProjectVersionState>();
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((fn) => fn());
}

export function subscribeProjectVersions(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function getProjectVersionState(projectSlug: string): ProjectVersionState {
  return store.get(projectSlug) ?? EMPTY_STATE;
}

export function getProjectVersions(projectSlug: string): ProjectVersionItem[] {
  return getProjectVersionState(projectSlug).versions;
}

// ---- Preference-based draft persistence ----
const DRAFT_PREF_PREFIX = "versionDraft:";
const LEGACY_DRAFT_PREFIX = "wave:versionDraft:";

/** In-memory draft cache, populated by syncVersionsFromServer */
const draftCache = new Map<string, VersionWizardDraft>();

function draftPrefKey(projectSlug: string): string {
  return `${DRAFT_PREF_PREFIX}${projectSlug}`;
}

function isValidDraft(value: unknown): value is VersionWizardDraft {
  if (!value || typeof value !== "object") return false;
  const d = value as Record<string, unknown>;
  return (
    typeof d.versionName === "string" &&
    typeof d.trainPct === "number" &&
    typeof d.validPct === "number"
  );
}

/**
 * Load draft from backend UserPreference API (async).
 * Falls back to legacy localStorage for migration.
 */
export async function loadVersionDraftFromServer(projectSlug: string): Promise<VersionWizardDraft | null> {
  if (!projectSlug) return null;

  try {
    const value = await getPreference(draftPrefKey(projectSlug));
    if (isValidDraft(value)) {
      draftCache.set(projectSlug, value);
      return value;
    }
  } catch {
    // Network error — fall through to legacy
  }

  // Legacy localStorage migration
  if (typeof localStorage !== "undefined") {
    try {
      const raw = localStorage.getItem(`${LEGACY_DRAFT_PREFIX}${projectSlug}`);
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (isValidDraft(parsed)) {
          localStorage.removeItem(`${LEGACY_DRAFT_PREFIX}${projectSlug}`);
          draftCache.set(projectSlug, parsed);
          void updatePreference(draftPrefKey(projectSlug), parsed);
          return parsed;
        }
      }
    } catch { /* ignore */ }
  }

  return null;
}

/**
 * Synchronous draft read from in-memory cache.
 * Used in useState initializers — returns null if not yet hydrated.
 */
export function loadVersionDraft(projectSlug: string): VersionWizardDraft | null {
  return draftCache.get(projectSlug) ?? null;
}

/** Save draft to backend UserPreference API (fire-and-forget). */
export function saveVersionDraft(projectSlug: string, draft: VersionWizardDraft): void {
  draftCache.set(projectSlug, draft);
  const current = getProjectVersionState(projectSlug);
  store.set(projectSlug, { ...current, draft });
  emit();

  void updatePreference(draftPrefKey(projectSlug), draft).catch(() => {
    // Silently ignore — data remains in memory cache
  });
}

/** Clear draft from backend UserPreference API. */
export function clearVersionDraft(projectSlug: string): void {
  draftCache.delete(projectSlug);
  const current = getProjectVersionState(projectSlug);
  store.set(projectSlug, { ...current, draft: null });
  emit();

  void deletePreference(draftPrefKey(projectSlug)).catch(() => { });
}

// ---- store mutations ----

function defaultVersionId(versions: ProjectVersionItem[]): string {
  return versions.reduce((best, ver) =>
    ver.version_num < best.version_num ? ver : best,
  ).id;
}

/** 从服务器水合版本列表 */
export async function syncVersionsFromServer(
  projectSlug: string,
  versions: ProjectVersionItem[],
): Promise<void> {
  const current = getProjectVersionState(projectSlug);
  const draft = current.draft ?? (await loadVersionDraftFromServer(projectSlug));
  let selectedVersionId = current.selectedVersionId;
  const showWizard = current.showWizard;

  if (versions.length === 0) {
    selectedVersionId = null;
  } else if (!showWizard) {
    const selectedStillExists =
      selectedVersionId != null && versions.some((v) => v.id === selectedVersionId);
    if (!selectedStillExists) {
      selectedVersionId = defaultVersionId(versions);
    }
  }

  store.set(projectSlug, {
    ...current,
    versions,
    selectedVersionId,
    draft,
    loading: false,
  });
  emit();
}

export function setVersionsLoading(projectSlug: string, loading: boolean): void {
  const current = getProjectVersionState(projectSlug);
  if (current.loading === loading) return;
  store.set(projectSlug, { ...current, loading });
  emit();
}

export function addVersion(projectSlug: string, version: ProjectVersionItem): void {
  const current = getProjectVersionState(projectSlug);
  store.set(projectSlug, {
    ...current,
    versions: [version, ...current.versions],
    selectedVersionId: version.id,
    showWizard: false,
  });
  clearVersionDraft(projectSlug);
  emit();
}

export function updateVersion(projectSlug: string, updated: ProjectVersionItem): void {
  const current = getProjectVersionState(projectSlug);
  store.set(projectSlug, {
    ...current,
    versions: current.versions.map((v) => (v.id === updated.id ? updated : v)),
  });
  emit();
}

export function removeVersion(projectSlug: string, versionId: string): void {
  const current = getProjectVersionState(projectSlug);
  const next = current.versions.filter((v) => v.id !== versionId);
  let selectedVersionId = current.selectedVersionId;
  let showWizard = current.showWizard;
  if (selectedVersionId === versionId) {
    selectedVersionId = next.length > 0 ? next[0]!.id : null;
    showWizard = next.length === 0;
  }
  store.set(projectSlug, {
    ...current,
    versions: next,
    selectedVersionId,
    showWizard,
  });
  emit();
}

export function setSelectedVersionId(projectSlug: string, id: string | null): void {
  const current = getProjectVersionState(projectSlug);
  if (current.selectedVersionId === id) return;
  store.set(projectSlug, {
    ...current,
    selectedVersionId: id,
    showWizard: id === null ? current.showWizard : false,
  });
  emit();
}

export function setShowWizard(projectSlug: string, show: boolean): void {
  const current = getProjectVersionState(projectSlug);
  if (current.showWizard === show) return;
  store.set(projectSlug, {
    ...current,
    showWizard: show,
    selectedVersionId: show ? null : current.selectedVersionId,
  });
  emit();
}

/** 处理实时 Socket.IO version_changed 事件 — 合并远程版本变更 */
export function handleRemoteVersionChange(
  projectSlug: string,
  change: { action: string; version?: ProjectVersionItem; version_id?: string },
): void {
  const current = getProjectVersionState(projectSlug);

  if (change.action === "created" && change.version) {
    // Avoid duplicates
    if (current.versions.some((v) => v.id === change.version!.id)) return;
    store.set(projectSlug, {
      ...current,
      versions: [change.version, ...current.versions],
    });
    emit();
  } else if (change.action === "deleted" && change.version_id) {
    const next = current.versions.filter((v) => v.id !== change.version_id);
    if (next.length === current.versions.length) return; // no change
    let selectedVersionId = current.selectedVersionId;
    if (selectedVersionId === change.version_id) {
      selectedVersionId = next.length > 0 ? next[0]!.id : null;
    }
    store.set(projectSlug, { ...current, versions: next, selectedVersionId });
    emit();
  }
}
