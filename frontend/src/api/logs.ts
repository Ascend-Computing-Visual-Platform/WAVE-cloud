import { api, unwrapApi } from "@/api/client";
import type { ApiEnvelope } from "@/types/api";

export interface LogEntry {
  id: number;
  level: string;
  logger_name: string;
  event: string;
  message: string;
  extra: Record<string, unknown> | null;
  user_id: number | null;
  request_id: string | null;
  request_method: string | null;
  request_path: string | null;
  status_code: number | null;
  source: string;
  created_at: string;
}

export interface LogListData {
  items: LogEntry[];
  total: number;
  page: number;
  page_size: number;
}

export interface LogStatsData {
  total: number;
  by_level: Record<string, number>;
  by_source: Record<string, number>;
  recent_error_count_24h: number;
}

export interface LogQueryParams {
  level?: string;
  source?: string;
  logger_name?: string;
  q?: string;
  start_time?: string;
  end_time?: string;
  page?: number;
  page_size?: number;
}

/** 查询系统日志 */
export async function fetchLogs(params: LogQueryParams = {}): Promise<LogListData> {
  return unwrapApi(api.get<ApiEnvelope<LogListData>>("/logs/", { params }));
}

/** 获取日志统计 */
export async function fetchLogStats(): Promise<LogStatsData> {
  return unwrapApi(api.get<ApiEnvelope<LogStatsData>>("/logs/stats"));
}

/** 清理过期日志 */
export async function cleanupLogs(days = 90): Promise<{ deleted: number }> {
  return unwrapApi(
    api.delete<ApiEnvelope<{ deleted: number }>>("/logs/cleanup", {
      params: { days },
    }),
  );
}

// ---------------------------------------------------------------------------
// 前端错误上报（无需登录）（接口层对齐）
// ---------------------------------------------------------------------------

export type FrontendLogPayload = {
  level?: "ERROR" | "WARNING" | "INFO";
  event: string;
  message: string;
  url?: string | null;
  user_agent?: string | null;
  stack?: string | null;
  component_stack?: string | null;
  extra?: Record<string, unknown> | null;
};

export async function reportFrontendLog(payload: FrontendLogPayload) {
  return unwrapApi(api.post("/logs/report", payload));
}
