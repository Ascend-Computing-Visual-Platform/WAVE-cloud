import { api, unwrapApi } from "@/api/client";
import type { ApiEnvelope } from "@/types/api";

export type CustomRoleItem = {
  id: number;
  name: string;
  description?: string | null;
  permissions: Record<string, unknown>;
};

export async function listCustomRoles(workspaceSlug: string): Promise<CustomRoleItem[]> {
  return unwrapApi(api.get<ApiEnvelope<CustomRoleItem[]>>(`/workspaces/${workspaceSlug}/roles`));
}

export async function createCustomRole(
  workspaceSlug: string,
  name: string,
  description?: string,
): Promise<CustomRoleItem> {
  return unwrapApi(
    api.post<ApiEnvelope<CustomRoleItem>>(`/workspaces/${workspaceSlug}/roles`, {
      name,
      description,
    }),
  );
}
