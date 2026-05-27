import { api, unwrapApi } from "@/api/client";
import type { ApiEnvelope } from "@/types/api";

export type ActivityItem = {
  id: string;
  type: "job" | "copilot";
  title: string;
  status: string;
  subtitle?: string;
  updated_at?: string | null;
  href: string;
};

export async function listActivity(limit = 20): Promise<ActivityItem[]> {
  const data = await unwrapApi(
    api.get<ApiEnvelope<{ items: ActivityItem[] }>>("/activity/", {
      params: { limit },
    }),
  );
  return data.items;
}
