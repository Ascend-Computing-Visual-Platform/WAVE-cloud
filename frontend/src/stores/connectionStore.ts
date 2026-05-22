import { create } from "zustand";

export type SocketUiState = "online" | "offline" | "reconnecting";

type MetricPoint = { t: number; loss: number; lr: number; jobId?: string };

type ConnectionState = {
  socketState: SocketUiState;
  lastError?: string;
  activeJobId?: string;
  logLines: string[];
  metrics: MetricPoint[];
  setSocketState: (s: SocketUiState, err?: string) => void;
  setActiveJobId: (jobId: string | undefined) => void;
  pushLog: (line: string, jobId?: string) => void;
  pushMetric: (p: MetricPoint) => void;
  resetRuntime: () => void;
};

function acceptsJob(activeJobId: string | undefined, eventJobId?: string): boolean {
  if (!activeJobId) return true;
  if (!eventJobId) return true;
  return eventJobId === activeJobId;
}

export const useConnectionStore = create<ConnectionState>((set, get) => ({
  socketState: "offline",
  lastError: undefined,
  activeJobId: undefined,
  logLines: [],
  metrics: [],
  setSocketState: (socketState, lastError) => set({ socketState, lastError }),
  setActiveJobId: (activeJobId) => set({ activeJobId }),
  pushLog: (line, jobId) => {
    if (!acceptsJob(get().activeJobId, jobId)) return;
    set((s) => ({
      logLines: [...s.logLines, line].slice(-500),
    }));
  },
  pushMetric: (p) => {
    if (!acceptsJob(get().activeJobId, p.jobId)) return;
    set((s) => ({
      metrics: [...s.metrics, p].slice(-2000),
    }));
  },
  resetRuntime: () => set({ logLines: [], metrics: [] }),
}));

export const MONITOR_JOB_STORAGE_KEY = "wave_monitor_job_id";
