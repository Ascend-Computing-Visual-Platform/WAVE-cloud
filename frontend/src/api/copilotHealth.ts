import axios from "axios";
import { api, unwrapApi } from "@/api/client";
import type { ApiEnvelope, CopilotSessionSummary } from "@/types/api";

/** Returns true if Copilot API is reachable and enabled. */
export async function isCopilotAvailable(): Promise<boolean> {
  try {
    await unwrapApi(api.get<ApiEnvelope<CopilotSessionSummary[]>>("/copilot/sessions"));
    return true;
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
