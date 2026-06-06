import { getApiStoredValueOr, setApiStoredValue, hydrateApiStoredValue } from "@/lib/apiStorage";

const KEY_PREFIX = "projectOnboarding:";

function prefKey(workspaceId?: string): string {
  return `${KEY_PREFIX}${workspaceId ?? "default"}`;
}

/** Hydrate onboarding state from backend (call once on workspace load). */
export function hydrateProjectOnboarding(workspaceId?: string): void {
  void hydrateApiStoredValue<string>(prefKey(workspaceId));
}

export function hasSeenProjectsWorkspace(workspaceId?: string): boolean {
  return getApiStoredValueOr<string>(prefKey(workspaceId), "") === "1";
}

export function markProjectsWorkspaceSeen(workspaceId?: string): void {
  setApiStoredValue(prefKey(workspaceId), "1");
}
