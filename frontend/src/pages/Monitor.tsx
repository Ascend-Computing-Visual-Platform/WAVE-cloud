import { Line } from "@antv/g2plot";
import { useEffect, useMemo, useRef } from "react";
import { useIsMobile } from "@/hooks/useMediaQuery";
import { isMockEnabled } from "@/api/client";
import { useConnectionStore } from "@/stores/connectionStore";

export function MonitorPage() {
  const metrics = useConnectionStore((s) => s.metrics);
  const logLines = useConnectionStore((s) => s.logLines);
  const pushMetric = useConnectionStore((s) => s.pushMetric);
  const pushLog = useConnectionStore((s) => s.pushLog);
  const isMobile = useIsMobile();

  const elRef = useRef<HTMLDivElement | null>(null);
  const plotRef = useRef<Line | null>(null);

  const data = useMemo(() => metrics.map((m) => ({ step: m.t, loss: m.loss, lr: m.lr })), [metrics]);

  useEffect(() => {
    if (!elRef.current) return;
    const chartHeight = isMobile ? 240 : 320;
    const plot = new Line(elRef.current, {
      data: [],
      xField: "step",
      yField: "loss",
      smooth: true,
      height: chartHeight,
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
  }, [isMobile]);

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

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <div>
        <h1 className="text-lg sm:text-xl font-semibold text-white">训练监控</h1>
        <p className="mt-1 text-sm text-zinc-400">
          AntV G2Plot 曲线 + Socket.io（`job:metrics` / `job:log`）；Mock 开启时本地定时注入假数据
        </p>
      </div>
      <div className="rounded-xl border border-white/10 bg-zinc-900/30 p-4">
        <div className="mb-2 text-sm font-medium text-white">Loss</div>
        <div ref={elRef} className="w-full" />
      </div>
      <div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
        <div className="rounded-xl border border-white/10 bg-zinc-900/30 p-4">
          <div className="mb-2 text-sm font-medium text-white">资源占用（占位）</div>
          <div className="text-sm text-zinc-300">GPU 利用率、显存、CPU、网络等由后端/Agent 上报后接表盘组件。</div>
        </div>
        <div className="rounded-xl border border-white/10 bg-zinc-900/30 p-4">
          <div className="mb-2 text-sm font-medium text-white">提示</div>
          <div className="text-sm text-zinc-300">
            Agent 断线不应推断训练已停止：此处仅影响日志/指标同步；训练进程由桌面端守护。
          </div>
        </div>
      </div>
      <div className="rounded-xl border border-white/10 bg-black/30 p-4">
        <div className="mb-2 text-sm font-medium text-white">日志 tail</div>
        <pre className="max-h-[240px] overflow-auto whitespace-pre-wrap break-words text-xs text-zinc-200">
          {logLines.length ? logLines.slice(-200).join("\n") : "// 等待 job:log 事件"}
        </pre>
      </div>
    </div>
  );
}
