import axios from "axios";
import { api, unwrapApi } from "@/api/client";
import { IS_WAVE_CLIENT } from "@/brand";
import type { ApiEnvelope } from "@/types/api";

/** Returns true if the unified WAVE Agent API is reachable and enabled. */
export async function isCopilotAvailable(): Promise<boolean> {
  if (IS_WAVE_CLIENT) return false;
  try {
    const status = await unwrapApi(
      api.get<ApiEnvelope<{ enabled: boolean }>>("/agent/status"),
    );
    return status.enabled;
  } catch (e) {
    if (axios.isAxiosError(e) && e.response?.status === 503) return false;
    const detail =
      axios.isAxiosError(e) && typeof e.response?.data === "object" && e.response.data !== null
        ? String((e.response.data as { detail?: string }).detail ?? "")
        : "";
    const msg = e instanceof Error ? e.message : String(e);
    if (msg.includes("503") || msg.includes("未启用") || detail.includes("未启用")) {
      return false;
    }
    return false;
  }
}
