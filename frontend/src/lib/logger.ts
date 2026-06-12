/**
 * 前端结构化日志工具 — 本地 console 输出 + 错误自动上报到后端。
 *
 * 用法：
 *   import { logger } from "@/lib/logger";
 *   logger.info("数据加载完成", { count: 42 });
 *   logger.error("请求失败", { url, status }, error);
 */

type LogLevel = "INFO" | "WARNING" | "ERROR";

interface LogContext {
  [key: string]: unknown;
}

interface FrontendLogPayload {
  level: LogLevel;
  event: string;
  message: string;
  url?: string;
  user_agent?: string;
  stack?: string;
  component_stack?: string;
  extra?: Record<string, unknown>;
}

// 上报队列 — 批量发送，减少请求次数
const _reportQueue: FrontendLogPayload[] = [];
let _flushTimer: ReturnType<typeof setTimeout> | null = null;
const FLUSH_INTERVAL = 5000; // 5秒批量发送
const MAX_QUEUE_SIZE = 20;

function _getApiBase(): string {
  try {
    const raw = import.meta.env.VITE_API_BASE?.trim();
    if (!raw) return "/api";
    if (
      typeof window !== "undefined" &&
      /^https?:\/\/(api|web)(:\d+)?(\/|$)/i.test(raw)
    ) {
      return "/api";
    }
    return raw;
  } catch {
    return "/api";
  }
}

async function _flushQueue(): Promise<void> {
  if (_reportQueue.length === 0) return;
  const batch = _reportQueue.splice(0, MAX_QUEUE_SIZE);
  try {
    const base = _getApiBase();
    // 逐条发送（后端 POST /api/logs/report 接受单条）
    await Promise.allSettled(
      batch.map((payload) =>
        fetch(`${base}/logs/report`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
          keepalive: true,
        })
      )
    );
  } catch {
    // 静默失败 — 日志上报不应影响用户体验
  }
}

function _enqueue(payload: FrontendLogPayload): void {
  _reportQueue.push(payload);
  if (_reportQueue.length >= MAX_QUEUE_SIZE) {
    if (_flushTimer) clearTimeout(_flushTimer);
    _flushTimer = null;
    void _flushQueue();
  } else if (!_flushTimer) {
    _flushTimer = setTimeout(() => {
      _flushTimer = null;
      void _flushQueue();
    }, FLUSH_INTERVAL);
  }
}

function _report(
  level: LogLevel,
  event: string,
  message: string,
  context?: LogContext,
  error?: Error
): void {
  const payload: FrontendLogPayload = {
    level,
    event,
    message,
    url: window.location.href,
    user_agent: navigator.userAgent,
  };

  if (error?.stack) {
    payload.stack = error.stack;
  }
  if (context) {
    const { component_stack: componentStack, ...rest } = context;
    if (componentStack != null) {
      payload.component_stack =
        typeof componentStack === "string"
          ? componentStack
          : JSON.stringify(componentStack);
    }
    if (Object.keys(rest).length > 0) {
      payload.extra = rest;
    }
  }

  _enqueue(payload);
}

// ---------------------------------------------------------------------------
// Logger 主体
// ---------------------------------------------------------------------------

export const logger = {
  /** 普通信息日志（仅 console，不上报） */
  info(event: string, context?: LogContext): void {
    if (import.meta.env.DEV) {
      console.log(`[INFO] ${event}`, context ?? "");
    }
  },

  /** 警告日志（console + 上报） */
  warn(event: string, context?: LogContext): void {
    console.warn(`[WARN] ${event}`, context ?? "");
    _report("WARNING", event, event, context);
  },

  /** 错误日志（console + 上报） */
  error(event: string, context?: LogContext, error?: Error): void {
    console.error(`[ERROR] ${event}`, context ?? "", error ?? "");
    _report("ERROR", event, error?.message ?? event, context, error);
  },

  /**
   * 报告 React ErrorBoundary 捕获的异常。
   * 在 componentDidCatch 中调用此方法。
   */
  reportReactError(error: Error, componentStack: string): void {
    console.error("[React Error]", error, componentStack);
    _report("ERROR", "react_error", error.message, { component_stack: componentStack }, error);
  },

  /**
   * 报告未捕获的全局错误（window.onerror / unhandledrejection）。
   * 在应用入口注册一次即可。
   */
  installGlobalHandlers(): void {
    window.addEventListener("error", (event) => {
      _report("ERROR", "uncaught_error", event.message, {
        filename: event.filename,
        lineno: event.lineno,
        colno: event.colno,
      }, event.error instanceof Error ? event.error : undefined);
    });

    window.addEventListener("unhandledrejection", (event) => {
      const reason: unknown = event.reason;
      const message =
        reason instanceof Error
          ? reason.message
          : typeof reason === "string"
            ? reason
            : "unknown";
      _report("ERROR", "unhandled_promise_rejection", message, {}, undefined);
    });
  },

  /**
   * 页面卸载前刷新上报队列。
   * 在应用入口注册一次即可。
   */
  installBeforeUnload(): void {
    window.addEventListener("beforeunload", () => {
      if (_reportQueue.length > 0) {
        // 使用 sendBeacon 保证页面关闭后仍能发送
        const base = _getApiBase();
        const batch = _reportQueue.splice(0);
        for (const payload of batch) {
          try {
            navigator.sendBeacon(
              `${base}/logs/report`,
              new Blob([JSON.stringify(payload)], { type: "application/json" })
            );
          } catch {
            // ignore
          }
        }
      }
    });
  },
};
