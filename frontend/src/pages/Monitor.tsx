import { Line } from "@antv/g2plot";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { isMockEnabled } from "@/api/client";
import { listJobs } from "@/api/jobs";
import type { JobItem } from "@/types/api";
import { subscribeJob, unsubscribeJob } from "@/socket/socketClient";
import { MONITOR_JOB_STORAGE_KEY, useConnectionStore } from "@/stores/connectionStore";

const MOCK_JOBS: JobItem[] = [
  {
    id: "job-mock-1",
    name: "Mock 训练",
    status: "running",
    mode: "local",
    updated_at: new Date().toISOString(),
  },
];

export function MonitorPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [jobs, setJobs] = useState<JobItem[]>([]);
  const [jobsError, setJobsError] = useState<string | undefined>(undefined);

  const socketState = useConnectionStore((s) => s.socketState);
  const metrics = useConnectionStore((s) => s.metrics);
  const logLines = useConnectionStore((s) => s.logLines);
  const setActiveJobId = useConnectionStore((s) => s.setActiveJobId);
  const resetRuntime = useConnectionStore((s) => s.resetRuntime);
  const pushMetric = useConnectionStore((s) => s.pushMetric);
  const pushLog = useConnectionStore((s) => s.pushLog);

  const selectedId = searchParams.get("job") ?? "";

  const elRef = useRef<HTMLDivElement | null>(null);
  const plotRef = useRef<Line | null>(null);
  const sessionHydratedRef = useRef(false);

  const activeJob = useMemo(() => jobs.find((j) => j.id === selectedId), [jobs, selectedId]);

  const data = useMemo(() => metrics.map((m) => ({ step: m.t, loss: m.loss, lr: m.lr })), [metrics]);

  const loadJobs = useCallback(async () => {
    if (isMockEnabled()) {
      setJobs(MOCK_JOBS);
      return;
    }
    try {
      setJobs(await listJobs());
      setJobsError(undefined);
    } catch (e) {
      setJobsError(e instanceof Error ? e.message : "加载任务失败");
    }
  }, []);

  useEffect(() => {
    queueMicrotask(() => {
      void loadJobs();
    });
  }, [loadJobs]);

  useEffect(() => {
    if (sessionHydratedRef.current) return;
    sessionHydratedRef.current = true;
    if (searchParams.get("job")) return;
    const stored = sessionStorage.getItem(MONITOR_JOB_STORAGE_KEY);
    if (!stored) return;
    queueMicrotask(() => {
      setSearchParams({ job: stored }, { replace: true });
    });
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    queueMicrotask(() => {
      setActiveJobId(selectedId || undefined);
    });
  }, [selectedId, setActiveJobId]);

  useEffect(() => {
    if (!selectedId || isMockEnabled()) return;
    const id = selectedId;
    queueMicrotask(() => {
      resetRuntime();
      subscribeJob(id);
    });
    sessionStorage.setItem(MONITOR_JOB_STORAGE_KEY, id);
    return () => {
      unsubscribeJob(id);
    };
  }, [selectedId, resetRuntime]);

  useEffect(() => {
    if (!elRef.current) return;
    const plot = new Line(elRef.current, {
      data: [],
      xField: "step",
      yField: "loss",
      smooth: true,
      height: 320,
      padding: [24, 24, 48, 48],
      xAxis: { title: { text: "step / epoch" } },
      yAxis: { title: { text: "loss" } },
      animation: false,
    });
    plot.render();
    plotRef.current = plot;
    return () => {
      plot.destroy();
      plotRef.current = null;
    };
  }, []);

  useEffect(() => {
    plotRef.current?.changeData(data.length ? data : [{ step: 0, loss: 0, lr: 0 }]);
  }, [data]);

  useEffect(() => {
    if (!isMockEnabled()) return;
    const id = window.setInterval(() => {
      const epoch = Date.now() / 1000;
      pushMetric({ t: epoch, loss: Math.abs(Math.sin(epoch / 3)) * 1.2 + Math.random() * 0.05, lr: 1e-3 });
      if (Math.random() < 0.35) {
        pushLog(`[mock] epoch=${epoch.toFixed(1)} loss=${(Math.random()).toFixed(4)}`);
      }
    }, 900);
    return () => window.clearInterval(id);
  }, [pushLog, pushMetric]);

  function onSelectJob(jobId: string) {
    if (!jobId) {
      setActiveJobId(undefined);
      setSearchParams({}, { replace: true });
      sessionStorage.removeItem(MONITOR_JOB_STORAGE_KEY);
      resetRuntime();
      return;
    }
    setSearchParams({ job: jobId }, { replace: true });
    setActiveJobId(jobId);
    resetRuntime();
    if (!isMockEnabled()) {
      subscribeJob(jobId);
    }
    sessionStorage.setItem(MONITOR_JOB_STORAGE_KEY, jobId);
  }

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-foreground">训练监控</h1>
          <p className="mt-1 text-sm text-zinc-400">
            选择任务后接收 Socket 推送；Agent 使用 <code className="text-zinc-300">agent_ingest_demo.py</code> 或 HTTP 上报
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`rounded-full px-2.5 py-1 text-xs ${
              socketState === "online"
                ? "bg-emerald-500/20 text-emerald-200"
                : socketState === "reconnecting"
                  ? "bg-amber-500/20 text-amber-200"
                  : "bg-zinc-500/20 text-zinc-300"
            }`}
          >
            Socket {socketState}
          </span>
          <button
            type="button"
            className="rounded-md bg-background/10 px-3 py-2 text-sm text-white ring-1 ring-white/15 hover:bg-background/15"
            onClick={() => resetRuntime()}
          >
            清空曲线
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-white/10 bg-zinc-900/30 p-4">
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-zinc-400">监控任务</span>
            <select
              className="min-w-60 rounded-md border border-white/10 bg-black/40 px-3 py-2 text-white"
              value={selectedId}
              onChange={(e) => onSelectJob(e.target.value)}
            >
              <option value="">全部（user 房间广播）</option>
              {jobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.name} · {j.status} · {j.mode}
                </option>
              ))}
            </select>
          </label>
          {activeJob ? (
            <div className="text-xs text-zinc-400">
              <div>
                ID: <span className="font-mono text-zinc-300">{activeJob.id}</span>
              </div>
              <div className="mt-1">
                三位一体：commit {activeJob.git_commit ?? "—"} · meta {activeJob.db_meta_version ?? "—"}
              </div>
            </div>
          ) : null}
          <Link className="text-sm text-indigo-300 hover:text-indigo-200" to="/jobs">
            管理任务 →
          </Link>
        </div>
        {jobsError ? <p className="mt-2 text-sm text-red-300">{jobsError}</p> : null}
        {!isMockEnabled() && !selectedId ? (
          <p className="mt-2 text-sm text-amber-200/90">建议先选择任务，便于过滤指标与日志。</p>
        ) : null}
      </div>

      <div className="rounded-xl border border-white/10 bg-zinc-900/30 p-4">
        <div className="mb-2 text-sm font-medium text-white">Loss</div>
        <div ref={elRef} className="w-full" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-white/10 bg-zinc-900/30 p-4">
          <div className="mb-2 text-sm font-medium text-white">资源占用（占位）</div>
          <div className="text-sm text-zinc-300">GPU / 显存等由后续 Agent 资源上报接入。</div>
        </div>
        <div className="rounded-xl border border-white/10 bg-zinc-900/30 p-4">
          <div className="mb-2 text-sm font-medium text-white">联调提示</div>
          <div className="text-sm text-zinc-300">
            Agent 断线不终止训练进程。后端须 <code className="text-zinc-200">uvicorn app.main:asgi_app</code>。
            演示：<code className="text-zinc-200">python backend/scripts/agent_ingest_demo.py --job-id …</code>
          </div>
        </div>
      </div>
      <div className="rounded-xl border border-white/10 bg-black/30 p-4">
        <div className="mb-2 text-sm font-medium text-white">日志 tail</div>
        <pre className="max-h-60 overflow-auto whitespace-pre-wrap wrap-break-word text-xs text-zinc-200">
          {logLines.length ? logLines.slice(-200).join("\n") : "// 等待 job:log 事件"}
        </pre>
      </div>
    </div>
  );
}
