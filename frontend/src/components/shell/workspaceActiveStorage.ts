import { getApiStoredValueOr, setApiStoredValue, hydrateApiStoredValue } from "@/lib/apiStorage";

const PREF_KEY = "workspace.activeSlug";
const EVENT_NAME = "workspace-changed";

/** Initialize: hydrate from backend (call once on app start). */
export function initActiveWorkspace(): void {
  void hydrateApiStoredValue<string>(PREF_KEY);
}

export function getActiveWorkspaceId(): string | null {
  return getApiStoredValueOr<string | null>(PREF_KEY, null);
}

export function setActiveWorkspaceId(slug: string) {
  setApiStoredValue(PREF_KEY, slug);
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
