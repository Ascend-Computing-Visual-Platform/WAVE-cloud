import axios, { type AxiosResponse } from "axios";
import type { ApiEnvelope } from "@/types/api";
import i18n from "@/i18n";
import { logger } from "@/lib/logger";
import { notifyTierRequired, type TierRequiredPayload } from "@/lib/tierUpgradeStore";

const useMock = import.meta.env.VITE_USE_MOCK === "true";

/** 浏览器无法解析 Docker 服务名；误配 VITE_API_BASE=http://api:5000/api 时回退为相对路径走 Vite 代理 */
export function resolveApiBase(): string {
  const raw = import.meta.env.VITE_API_BASE?.trim();
  if (!raw) return "/api";
  if (typeof window !== "undefined" && /^https?:\/\/(api|web)(:\d+)?(\/|$)/i.test(raw)) {
    return "/api";
  }
  return raw;
}

/**
 * Resolve a media URL from the backend to an absolute URL the browser
 * can load directly.  vite preview does NOT proxy, so relative paths
 * like "/api/media/dataset-image?tk=..." need the full origin prepended.
 */
export function resolveMediaUrl(path: string): string {
  if (!path || path.startsWith("http://") || path.startsWith("https://") || path.startsWith("blob:")) {
    return path;
  }
  const base = resolveApiBase();
  if (base.startsWith("http")) {
    const origin = new URL(base).origin;
    return origin + path;
  }
  // base is relative (e.g. "/api") — proxy is expected to handle it
  return path;
}

/** Parse 402 TIER_REQUIRED body for tests and interceptors. */
export function extractTierRequiredPayload(
  status: number,
  body: unknown,
): TierRequiredPayload | null {
  if (status !== 402 || !body || typeof body !== "object") return null;
  const envelope = body as {
    code?: string;
    data?: { required?: string; current?: string; upgrade_url?: string };
  };
  if (
    envelope.code !== "TIER_REQUIRED" ||
    !envelope.data?.required ||
    !envelope.data?.current ||
    !envelope.data?.upgrade_url
  ) {
    return null;
  }
  return {
    required: envelope.data.required,
    current: envelope.data.current,
    upgrade_url: envelope.data.upgrade_url,
  };
}

export const api = axios.create({
  baseURL: resolveApiBase(),
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("access_token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err: unknown) => {
    if (axios.isAxiosError(err)) {
      const status = err.response?.status;
      const url = err.config?.url ?? "";
      if (status === 401) {
        localStorage.removeItem("access_token");
        window.location.assign("/login");
      } else if (status === 402) {
        const payload = extractTierRequiredPayload(status, err.response?.data);
        if (payload) notifyTierRequired(payload);
      } else if (status && status >= 500) {
        logger.error("api_server_error", {
          url,
          status,
          method: err.config?.method?.toUpperCase(),
        }, err);
      } else if (status && status >= 400) {
        logger.warn("api_client_error", {
          url,
          status,
          method: err.config?.method?.toUpperCase(),
        });
      } else if (!status) {
        logger.error("api_network_error", { url }, err);
      }
    }
    return Promise.reject(err instanceof Error ? err : new Error(String(err)));
  },
);

export function isMockEnabled(): boolean {
  return useMock;
}

/** FastAPI `detail` 或 ApiEnvelope `error` 等常见错误体 */
export function apiErrorMessage(
  err: unknown,
  fallback = i18n.t("common:requestFailed"),
): string {
  if (axios.isAxiosError(err)) {
    const data: unknown = err.response?.data;
    if (data && typeof data === "object") {
      const detail = (data as { detail?: string | { msg?: string }[] }).detail;
      if (typeof detail === "string" && detail) return detail;
      if (Array.isArray(detail) && detail.length > 0) {
        const first = detail[0];
        if (first && typeof first === "object" && "msg" in first && first.msg) {
          return String(first.msg);
        }
      }
      const error = (data as { error?: string }).error;
      if (typeof error === "string" && error) return error;
    }
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export async function unwrapApi<T>(promise: Promise<AxiosResponse<ApiEnvelope<T>>>): Promise<T> {
  const { data } = await promise;
  if (!data.ok) {
    throw new Error(data.error || i18n.t("common:requestFailed"));
  }
  return data.data;
}
