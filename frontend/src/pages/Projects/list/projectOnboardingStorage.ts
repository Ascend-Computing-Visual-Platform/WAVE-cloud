const KEY_PREFIX = "wave_projects_workspace_seen:";

function storageKey(workspaceId?: string): string {
  return `${KEY_PREFIX}${workspaceId ?? "default"}`;
}

export function hasSeenProjectsWorkspace(workspaceId?: string): boolean {
  if (typeof localStorage === "undefined") return false;
  return localStorage.getItem(storageKey(workspaceId)) === "1";
}

export function markProjectsWorkspaceSeen(workspaceId?: string): void {
  if (typeof localStorage === "undefined") return;
  localStorage.setItem(storageKey(workspaceId), "1");
}
