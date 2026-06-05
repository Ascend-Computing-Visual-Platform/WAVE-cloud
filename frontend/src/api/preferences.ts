import { api, unwrapApi } from "@/api/client";
import type { ApiEnvelope } from "@/types/api";

/** 获取当前用户的所有偏好设置 */
export async function getPreferences(): Promise<Record<string, unknown>> {
  return unwrapApi(api.get<ApiEnvelope<Record<string, unknown>>>("/preferences"));
}

/** 获取指定的偏好设置 */
export async function getPreference(key: string): Promise<unknown> {
  return unwrapApi(api.get<ApiEnvelope<unknown>>(`/preferences/${encodeURIComponent(key)}`));
}

/** 更新偏好设置 */
export async function updatePreference(key: string, value: unknown): Promise<void> {
  await unwrapApi(
    api.put<ApiEnvelope<{ key: string; value: unknown }>>("/preferences", { key, value }),
  );
}

/** 删除偏好设置 */
export async function deletePreference(key: string): Promise<void> {
  await unwrapApi(api.delete<ApiEnvelope<{ deleted: boolean }>>(`/preferences/${encodeURIComponent(key)}`));
}
