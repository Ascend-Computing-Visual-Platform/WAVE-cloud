import axios, { type AxiosResponse } from "axios";
import type { ApiEnvelope } from "@/types/api";
import { notifyTierRequired } from "@/lib/tierUpgradeStore";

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
      if (status === 401) {
        localStorage.removeItem("access_token");
        window.location.assign("/login");
      } else if (status === 402) {
        const body = err.response?.data as {
          code?: string;
          data?: { required?: string; current?: string; upgrade_url?: string };
        };
        if (
          body?.code === "TIER_REQUIRED" &&
          body.data?.required &&
          body.data?.current &&
          body.data?.upgrade_url
        ) {
          notifyTierRequired({
            required: body.data.required,
            current: body.data.current,
            upgrade_url: body.data.upgrade_url,
          });
        }
      }
    }
    return Promise.reject(err);
  },
);

export function isMockEnabled(): boolean {
  return useMock;
}

export async function unwrapApi<T>(promise: Promise<AxiosResponse<ApiEnvelope<T>>>): Promise<T> {
  const { data } = await promise;
  if (!data.ok) {
    throw new Error(data.error || "请求失败");
  }
  return data.data;
}
