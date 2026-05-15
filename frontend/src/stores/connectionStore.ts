import { create } from "zustand";

export type SocketUiState = "online" | "offline" | "reconnecting";

type MetricPoint = { t: number; loss: number; lr: number };

type ConnectionState = {
  socketState: SocketUiState;
  lastError?: string;
  logLines: string[];
  metrics: MetricPoint[];
  setSocketState: (s: SocketUiState, err?: string) => void;
  pushLog: (line: string) => void;
  pushMetric: (p: MetricPoint) => void;
  resetRuntime: () => void;
};

export const useConnectionStore = create<ConnectionState>((set) => ({
  socketState: "offline",
  lastError: undefined,
  logLines: [],
  metrics: [],
  setSocketState: (socketState, lastError) => set({ socketState, lastError }),
  pushLog: (line) =>
    set((s) => ({
      logLines: [...s.logLines, line].slice(-500),
    })),
  pushMetric: (p) =>
    set((s) => ({
      metrics: [...s.metrics, p].slice(-2000),
    })),
  resetRuntime: () => set({ logLines: [], metrics: [] }),
}));
