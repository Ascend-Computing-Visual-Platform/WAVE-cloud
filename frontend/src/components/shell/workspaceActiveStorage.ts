const STORAGE_KEY = "active_workspace_slug";

export function getActiveWorkspaceId(): string | null {
  return localStorage.getItem(STORAGE_KEY);
}

export function setActiveWorkspaceId(slug: string) {
  localStorage.setItem(STORAGE_KEY, slug);
}
