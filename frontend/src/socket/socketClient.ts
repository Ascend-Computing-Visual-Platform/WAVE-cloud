import { io, type Socket } from "socket.io-client";
import { useConnectionStore } from "@/stores/connectionStore";

let socket: Socket | null = null;

function resolveSocketUrl(): string | undefined {
  const v = import.meta.env.VITE_SOCKET_URL?.trim();
  if (!v) return undefined;
  return v;
}

export function getSocket(): Socket | null {
  return socket;
}

export function disconnectSocket(): void {
  socket?.disconnect();
  socket = null;
  useConnectionStore.getState().setSocketState("offline");
}

export function connectSocket(): Socket | null {
  const token = localStorage.getItem("access_token");
  if (!token) {
    useConnectionStore.getState().setSocketState("offline");
    return null;
  }

  if (socket?.connected) return socket;

  const url = resolveSocketUrl();
  socket = io(url, {
    path: "/socket.io",
    auth: (cb) => {
      cb({ token: localStorage.getItem("access_token") ?? "" });
    },
    transports: ["websocket", "polling"],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 500,
    reconnectionDelayMax: 20_000,
    randomizationFactor: 0.5,
    autoConnect: true,
  });

  socket.io.on("reconnect_attempt", () => {
    useConnectionStore.getState().setSocketState("reconnecting");
  });

  socket.on("connect", () => {
    useConnectionStore.getState().setSocketState("online", undefined);
  });

  socket.on("disconnect", (reason) => {
    useConnectionStore.getState().setSocketState("offline", reason);
  });

  socket.on("connect_error", (err) => {
    useConnectionStore.getState().setSocketState("offline", err.message);
  });

  socket.on("job:log", (payload: { line?: string; job_id?: string } | string) => {
    const line = typeof payload === "string" ? payload : payload.line;
    if (!line) return;
    const jobId = typeof payload === "object" ? payload.job_id : undefined;
    useConnectionStore.getState().pushLog(line, jobId);
  });

  socket.on("job:metrics", (payload: { epoch?: number; loss?: number; lr?: number; job_id?: string }) => {
    const loss = typeof payload.loss === "number" ? payload.loss : 0;
    const lr = typeof payload.lr === "number" ? payload.lr : 0;
    const t = typeof payload.epoch === "number" ? payload.epoch : Date.now();
    const jobId = payload.job_id;
    useConnectionStore.getState().pushMetric({ t, loss, lr, jobId });
  });

  // 项目版本变更 — 团队协作实时同步
  socket.on("project:version_changed", (payload: {
    project_id: number;
    action: string;
    version?: import("@/types/api").ProjectVersionItem;
    version_id?: string;
  }) => {
    // 延迟导入避免循环依赖
    import("@/pages/Projects/versions/projectVersionStore").then(
      ({ handleRemoteVersionChange }) => {
        // 需要 projectSlug → 从当前 URL 推断，或通过全局映射
        // 此处通过 store 查找 project_id 对应的 slug
        handleRemoteVersionChange(String(payload.project_id), {
          action: payload.action,
          version: payload.version,
          version_id: payload.version_id,
        });
      },
    ).catch(() => {});
  });

  return socket;
}

/** 订阅指定任务房间（可选；登录后已进入 user 房间，可收该用户全部任务事件） */
export function subscribeJob(jobId: string): void {
  getSocket()?.emit("job_subscribe", { job_id: jobId });
}

export function unsubscribeJob(jobId: string): void {
  getSocket()?.emit("job_unsubscribe", { job_id: jobId });
}
