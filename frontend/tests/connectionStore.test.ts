import { beforeEach, describe, expect, it } from "vitest";
import { useConnectionStore } from "@/stores/connectionStore";

describe("useConnectionStore", () => {
  beforeEach(() => {
    useConnectionStore.setState({
      socketState: "offline",
      lastError: undefined,
      activeJobId: undefined,
      logLines: [],
      metrics: [],
    });
  });

  it("truncates log lines to 500 entries", () => {
    const { pushLog } = useConnectionStore.getState();
    for (let i = 0; i < 510; i += 1) {
      pushLog(`line-${i}`);
    }
    const { logLines } = useConnectionStore.getState();
    expect(logLines).toHaveLength(500);
    expect(logLines[0]).toBe("line-10");
    expect(logLines.at(-1)).toBe("line-509");
  });

  it("truncates metrics to 2000 entries", () => {
    const { pushMetric } = useConnectionStore.getState();
    for (let i = 0; i < 2010; i += 1) {
      pushMetric({ t: i, loss: 0.1, lr: 0.01 });
    }
    const { metrics } = useConnectionStore.getState();
    expect(metrics).toHaveLength(2000);
    expect(metrics[0]?.t).toBe(10);
    expect(metrics.at(-1)?.t).toBe(2009);
  });

  it("filters events when activeJobId is set", () => {
    useConnectionStore.setState({ activeJobId: "job-a" });
    const { pushLog, pushMetric } = useConnectionStore.getState();
    pushLog("for a", "job-a");
    pushLog("for b", "job-b");
    pushMetric({ t: 1, loss: 0.1, lr: 0, jobId: "job-a" });
    pushMetric({ t: 2, loss: 0.2, lr: 0, jobId: "job-b" });
    const state = useConnectionStore.getState();
    expect(state.logLines).toEqual(["for a"]);
    expect(state.metrics).toHaveLength(1);
    expect(state.metrics[0]?.t).toBe(1);
  });

  it("resetRuntime clears logs and metrics", () => {
    const { pushLog, pushMetric, resetRuntime } = useConnectionStore.getState();
    pushLog("hello");
    pushMetric({ t: 1, loss: 0, lr: 0 });
    resetRuntime();
    const state = useConnectionStore.getState();
    expect(state.logLines).toEqual([]);
    expect(state.metrics).toEqual([]);
  });
});
