import axios, { type AxiosResponse } from "axios";
import type { ApiEnvelope } from "@/types/api";

const useMock = import.meta.env.VITE_USE_MOCK === "true";

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE ?? "/api",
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
    if (axios.isAxiosError(err) && err.response?.status === 401) {
      localStorage.removeItem("access_token");
      window.location.assign("/login");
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
