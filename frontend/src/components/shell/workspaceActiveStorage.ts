const STORAGE_KEY = "active_workspace_slug";
const EVENT_NAME = "workspace-changed";

export function getActiveWorkspaceId(): string | null {
  return localStorage.getItem(STORAGE_KEY);
}

export function setActiveWorkspaceId(slug: string) {
  localStorage.setItem(STORAGE_KEY, slug);
  window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: slug }));
}

export function subscribeActiveWorkspaceId(callback: () => void): () => void {
  const handler = () => callback();
  window.addEventListener(EVENT_NAME, handler);
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener(EVENT_NAME, handler);
    window.removeEventListener("storage", handler);
  };
}
