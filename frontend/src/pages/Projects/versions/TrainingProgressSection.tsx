import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { emptyStateClass, statusBadgeClass } from "@/lib/m3Classes";
import type { JobItem } from "@/types/api";
import { controlJob, listJobCheckpoints, patchJob, readRecentJobLogs } from "@/api/jobs";
import { connectSocket, subscribeJob, unsubscribeJob } from "@/socket/socketClient";
import { useConnectionStore } from "@/stores/connectionStore";

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

interface TrainingMetricPoint {
  epoch: number;
  value: number;
}

interface TrainingMetrics {
  mAP50: number;
  precision: number;
  recall: number;
  f1: number;
  boxLoss: TrainingMetricPoint[];
  classLoss: TrainingMetricPoint[];
  objectLoss: TrainingMetricPoint[];
  lossHistory: TrainingMetricPoint[];
}

/* ------------------------------------------------------------------ */
/*  Parse real metrics from job.metrics_summary                         */
/* ------------------------------------------------------------------ */

function parseMetrics(metricsSummary: Record<string, unknown> | null | undefined): TrainingMetrics {
  const snap = metricsSummary ?? {};

  // Use real metrics when available; only fallback to empty/synthetic when missing
  return {
    mAP50: typeof snap.mAP50 === "number" ? snap.mAP50 : 0,
    precision: typeof snap.precision === "number" ? snap.precision : 0,
    recall: typeof snap.recall === "number" ? snap.recall : 0,
    f1: typeof snap.f1 === "number" ? snap.f1 : 0,
    boxLoss: normalizeHistory(snap.box_loss_history),
    classLoss: normalizeHistory(snap.class_loss_history),
    objectLoss: normalizeHistory(snap.object_loss_history),
    lossHistory: normalizeHistory(snap.loss_history),
  };
}

function normalizeHistory(raw: unknown): TrainingMetricPoint[] {
  if (Array.isArray(raw) && raw.length > 0) {
    return raw
      .filter((p: unknown): p is TrainingMetricPoint => {
        if (p == null || typeof p !== "object") return false;
        const obj = p as Record<string, unknown>;
        return typeof obj.epoch === "number" && typeof obj.value === "number";
      })
      .sort((a, b) => a.epoch - b.epoch);
  }
  return [];
}

const NO_POINTS: TrainingMetricPoint[] = [];

/* ------------------------------------------------------------------ */
/*  Metric bar (vertical fill)                                         */
/* ------------------------------------------------------------------ */

function MetricBar({
  label,
  value,
  color = "bg-[var(--primary)]",
}: {
  label: string;
  value: number;
  color?: string;
}) {
  const pct = Math.min(100, Math.max(0, value));
  return (
    <div className="flex items-center gap-x-3">
      <div className="relative h-9 w-2">
        <div className="flex-shrink-0 rounded-full relative bg-card ring-1 ring-border h-9 w-2">
          <div
            className={`h-full rounded-full bg-muted ring-1 ring-offset-0 ${color}`}
            style={{ height: `${pct}%`, position: "absolute", bottom: 0, width: "100%" }}
          />
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <div className="text-[13px] text-muted-foreground">{label}</div>
        <div className="w-10 truncate font-mono text-xs font-medium text-foreground">
          {value.toFixed(1)}%
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Canvas loss charts                                                 */
/* ------------------------------------------------------------------ */

function readCssVar(name: string): string {
  try {
    return (
      getComputedStyle(document.documentElement).getPropertyValue(name).trim() ||
      ""
    );
  } catch {
    return "";
  }
}

// canvas 不支持 CSS var()，这里从主题 token 解析出实际颜色（跟随浅色/深色主题）
const chartColors = {
  grid: readCssVar("--outline-variant") || "#e5e7eb",
  axis: readCssVar("--outline") || "#9ca3af",
  line: readCssVar("--primary") || "#3b82f6",
  bg: readCssVar("--surface-container-lowest") || "#f9fafb",
};

function drawLossChart(
  canvas: HTMLCanvasElement,
  data: TrainingMetricPoint[],
  height: number,
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  canvas.width = rect.width * dpr;
  canvas.height = height * dpr;
  ctx.scale(dpr, dpr);

  const w = rect.width;
  const h = height;
  const pad = { top: 16, right: 16, bottom: 28, left: 40 };
  const pw = w - pad.left - pad.right;
  const ph = h - pad.top - pad.bottom;

  const xs = data.map((d) => d.epoch);
  const ys = data.map((d) => d.value);
  const xMin = Math.min(...xs);
  const xMax = Math.max(...xs);
  const yMin = 0;
  const yMax = Math.max(...ys) * 1.1 || 1;
  const sx = (v: number) => pad.left + ((v - xMin) / (xMax - xMin || 1)) * pw;
  const sy = (v: number) => pad.top + ph - ((v - yMin) / (yMax - yMin || 1)) * ph;

  // bg
  ctx.fillStyle = chartColors.bg;
  ctx.fillRect(0, 0, w, h);

  // grid
  ctx.strokeStyle = chartColors.grid;
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const y = pad.top + (ph * i) / 4;
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(w - pad.right, y);
    ctx.stroke();
  }

  // y labels
  ctx.fillStyle = chartColors.axis;
  ctx.font = "10px monospace";
  ctx.textAlign = "right";
  for (let i = 0; i <= 4; i++) {
    const val = yMin + ((yMax - yMin) * (4 - i)) / 4;
    const y = pad.top + (ph * i) / 4;
    ctx.fillText(val.toFixed(2), pad.left - 6, y + 3);
  }

  // x labels
  ctx.textAlign = "center";
  const xSteps = Math.min(5, xMax - xMin);
  for (let i = 0; i <= xSteps; i++) {
    const val = xMin + ((xMax - xMin) * i) / (xSteps || 1);
    const x = sx(val);
    ctx.fillText(Math.round(val).toString(), x, h - pad.bottom + 14);
  }

  // line
  ctx.strokeStyle = chartColors.line;
  ctx.lineWidth = 2;
  ctx.beginPath();
  data.forEach((d, i) => {
    const x = sx(d.epoch);
    const y = sy(d.value);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();

  // dots
  const dotEvery = Math.max(1, Math.floor(data.length / 10));
  data.forEach((d, idx) => {
    if (idx % dotEvery !== 0 && idx !== data.length - 1) return;
    ctx.fillStyle = chartColors.line;
    ctx.beginPath();
    ctx.arc(sx(d.epoch), sy(d.value), 2.5, 0, Math.PI * 2);
    ctx.fill();
  });
}

function LossChart({
  data,
  title,
  height = 288,
}: {
  data: TrainingMetricPoint[];
  title: string;
  height?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || data.length < 2) return;
    drawLossChart(canvas, data, height);
  }, [data, height]);

  return (
    <div className="h-72 w-full md:w-1/3">
      <div className="flex h-full flex-col">
        <div className="text-[10px] font-medium text-muted-foreground mb-1 ml-10">{title}</div>
        <div className="relative min-h-0 flex-1">
          <div className="absolute bottom-[4.5rem] right-5 z-[5] flex items-center gap-2.5">
            <button className="flex h-7 w-7 items-center justify-center rounded-md border border-border bg-card text-xs text-muted-foreground opacity-80 transition-colors hover:bg-muted hover:text-foreground hover:opacity-100" title="Zoom In">
              <i className="far fa-plus" />
            </button>
            <button className="flex h-7 w-7 items-center justify-center rounded-md border border-border bg-card text-xs text-muted-foreground opacity-80 transition-colors hover:bg-muted hover:text-foreground hover:opacity-100" title="Zoom Out">
              <i className="far fa-minus" />
            </button>
          </div>
          <canvas ref={canvasRef} role="img" height={height} width={145} style={{ display: "block", boxSizing: "border-box", height, width: "100%" }} />
        </div>
      </div>
    </div>
  );
}

function MainLossChart({
  data,
  height = 416,
}: {
  data: TrainingMetricPoint[];
  height?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || data.length < 2) return;
    drawLossChart(canvas, data, height);
  }, [data, height]);

  return (
    <canvas ref={canvasRef} role="img" height={height} style={{ display: "block", boxSizing: "border-box", height, width: "100%" }} />
  );
}

/* ------------------------------------------------------------------ */
/*  Shared sub-components                                              */
/* ------------------------------------------------------------------ */

function ModelInfoGrid({
  modelName,
  modelType,
  updatedAt,
  t,
}: {
  modelName: string;
  modelType: string;
  updatedAt: string;
  t: (key: string) => string;
}) {
  return (
    <div className="grid-cols-1 grid-rows-4 md:grid-cols-2 md:grid-rows-2 lg:auto-cols-fr lg:grid-rows-2 grid grid-flow-col gap-4 xl:min-w-0 xl:flex-shrink xl:gap-x-12">
      <div className="col-span-1 row-span-1">
        <div className="flex flex-col gap-1.5">
          <div className="text-sm font-medium text-muted-foreground">{t("versionDetail.training.modelUrl")}</div>
          <div className="flex items-center text-sm text-foreground">
            <div className="flex items-center gap-1">
              <div className="max-w-[200px] truncate">{modelName}</div>
              <button
                type="button"
                className="btn2 small ghost circle relative ml-1 flex !h-5 !w-5 flex-none !rounded !text-[10px]"
                title="Copy"
                onClick={() => { void navigator.clipboard.writeText(modelName).then(() => toast.success("已复制")); }}
              >
                <i className="fal fa-copy !m-0" />
              </button>
            </div>
          </div>
        </div>
      </div>
      <div className="col-span-1 row-span-1">
        <div className="flex flex-col gap-1.5">
          <div className="text-sm font-medium text-muted-foreground">{t("versionDetail.training.updatedOn")}</div>
          <div className="flex items-center text-sm text-foreground">
            <div className="flex items-center gap-2">{updatedAt}</div>
          </div>
        </div>
      </div>
      <div className="col-span-1 row-span-1">
        <div className="flex flex-col gap-1.5">
          <div className="text-sm font-medium text-muted-foreground">{t("versionDetail.training.checkpoint")}</div>
          <div className="flex items-center text-sm text-foreground">-</div>
        </div>
      </div>
      <div className="col-span-1 row-span-1">
        <div className="flex flex-col gap-1.5">
          <div className="text-sm font-medium text-muted-foreground">{t("versionDetail.training.modelType")}</div>
          <div className="flex items-center text-sm text-foreground">{modelType}</div>
        </div>
      </div>
    </div>
  );
}

function MetricsCard({
  metrics,
  t,
}: {
  metrics: TrainingMetrics;
  t: (key: string) => string;
}) {
  const hasMetrics = metrics.mAP50 > 0 || metrics.precision > 0 || metrics.recall > 0 || metrics.f1 > 0;

  return (
    <div className="flex flex-col gap-2 rounded-lg border border-border bg-muted p-5">
      <div className="flex flex-row items-center justify-between">
        <div className="flex flex-row items-center gap-1">
          <span className="text-sm font-medium text-muted-foreground">{t("versionDetail.training.metrics")}</span>
          <i className="far fa-question-circle flex h-6 w-6 flex-none items-center justify-center rounded text-sm text-muted-foreground transition duration-200 hover:bg-muted hover:text-foreground" aria-expanded="false" />
        </div>
      </div>
      {hasMetrics ? (
        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between gap-x-4 gap-y-2">
            <div className="whitespace-nowrap text-[10px] text-muted-foreground">{t("versionDetail.training.validSet")}</div>
            <div className="flex flex-row items-center gap-1">
              <div className="text-[10px] text-muted-foreground">{t("versionDetail.training.external")}</div>
              <i className="far fa-question-circle flex h-4 w-4 flex-none items-center justify-center rounded text-[10px] text-muted-foreground transition duration-200 hover:bg-muted hover:text-foreground" aria-expanded="false" />
            </div>
          </div>
          <div className="flex w-full flex-nowrap gap-4 pt-1 md:w-min md:flex-wrap lg:flex-nowrap lg:gap-x-6">
            <MetricBar label={t("versionDetail.training.map50")} value={metrics.mAP50} />
            <MetricBar label={t("versionDetail.training.precision")} value={metrics.precision} />
            <MetricBar label={t("versionDetail.training.recall")} value={metrics.recall} />
            <MetricBar label={t("versionDetail.training.f1")} value={metrics.f1} />
          </div>
        </div>
      ) : (
        <p className="text-[11px] text-tertiary py-2">—</p>
      )}
    </div>
  );
}

function GraphsSection({
  metrics,
  liveLossHistory,
  isRunning,
  t,
}: {
  metrics: TrainingMetrics;
  liveLossHistory: TrainingMetricPoint[];
  isRunning: boolean;
  t: (key: string) => string;
}) {
  const lossData = liveLossHistory.length > 1 ? liveLossHistory : metrics.lossHistory;
  const hasGraphs =
    lossData.length > 1 ||
    metrics.boxLoss.length > 1 ||
    metrics.classLoss.length > 1 ||
    metrics.objectLoss.length > 1;

  return (
    <div className="mt-4">
      <div className="flex flex-col gap-2 pb-6">
        <div className="flex flex-row items-center justify-between gap-2">
          <h5 className="m-0 truncate text-lg font-semibold text-foreground">
            {t("versionDetail.training.trainingProgress")}
          </h5>
          {isRunning && (
            <div className="animated flex animate-pulse flex-row items-center gap-2 text-xs text-light-blue-500">
              <i className="far fa-diagram-project" />
              <span className="font-mono">Training...</span>
            </div>
          )}
        </div>
        {isRunning && (
          <div className="flex flex-row gap-1 text-sm">
            <span>20 {t("versionDetail.training.minutes")}</span> {t("versionDetail.training.remaining")}
          </div>
        )}
        {hasGraphs ? (
          <div className="mt-6">
            <div className="mt-4">
              <div className="px-2">
                <div id="trainingGraphContainer-React" style={{ height: "26rem" }}>
                  <div className="flex h-full flex-col">
                    <div className="relative min-h-0 flex-1">
                      <div className="absolute bottom-[4.5rem] right-5 z-[5] flex items-center gap-2.5">
                        <button className="flex h-7 w-7 items-center justify-center rounded-md border border-border bg-card text-xs text-muted-foreground opacity-80 transition-colors hover:bg-muted hover:text-foreground hover:opacity-100" title="Zoom In">
                          <i className="far fa-plus" />
                        </button>
                        <button className="flex h-7 w-7 items-center justify-center rounded-md border border-border bg-card text-xs text-muted-foreground opacity-80 transition-colors hover:bg-muted hover:text-foreground hover:opacity-100" title="Zoom Out">
                          <i className="far fa-minus" />
                        </button>
                      </div>
                      <MainLossChart data={lossData.length > 1 ? lossData : NO_POINTS} height={416} />
                    </div>
                  </div>
                </div>
                <div className="flex flex-col overflow-auto md:flex-row">
                  <LossChart data={metrics.boxLoss.length > 1 ? metrics.boxLoss : NO_POINTS} title={t("versionDetail.training.boxLoss")} />
                  <LossChart data={metrics.classLoss.length > 1 ? metrics.classLoss : NO_POINTS} title={t("versionDetail.training.classLoss")} />
                  <LossChart data={metrics.objectLoss.length > 1 ? metrics.objectLoss : NO_POINTS} title={t("versionDetail.training.objectLoss")} />
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Evaluation upgrade banner (succeeded state)                        */
/* ------------------------------------------------------------------ */

function EvaluationUpgradeBanner({ t }: { t: (key: string) => string }) {
  return (
    <div className="rounded-b-lg flex flex-col items-start justify-center gap-4 border border-[var(--warning-banner-border)] bg-[var(--warning-banner-bg)] p-6">
      <div className="flex w-full flex-row flex-wrap items-start justify-between gap-3">
        <div className="flex flex-row items-center gap-3">
          <div className="self-center flex items-center justify-center">
            <div className="chip square yellow cursor-pointer interactive">
              <i className="fas fa-lock" />
            </div>
          </div>
          <h4 className="text-lg font-medium text-[var(--warning-banner-strong-fg)]">
            {t("versionDetail.training.evaluationTitle")}
          </h4>
        </div>
        <div className="flex flex-row flex-wrap items-center gap-2 lg:flex-nowrap">
          <div className="chip text yellow text-xs">{t("versionDetail.training.metricsExplorer")}</div>
          <div className="chip text yellow text-xs">{t("versionDetail.training.improvementRecommendations")}</div>
          <div className="chip text yellow text-xs">{t("versionDetail.training.confusionMatrix")}</div>
          <div className="chip text yellow text-xs">{t("versionDetail.training.moreFeatures")}</div>
        </div>
      </div>
      <p className="py-1 text-left text-sm text-[var(--warning-banner-fg)]">
        {t("versionDetail.training.evaluationDesc")}
      </p>
      <Button type="button" className="relative w-full">
        {t("versionDetail.training.evaluationUpgrade")}
      </Button>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Main component                                                     */
/* ------------------------------------------------------------------ */

export function TrainingProgressSection({
  job,
  projectSlug,
  versionId,
  onJobChanged,
}: {
  job: JobItem;
  projectSlug: string;
  versionId: string;
  onJobChanged?: (job: JobItem) => void;
}) {
  const { t } = useTranslation("projects");

  const isRunning = job.status === "running";
  const isQueued = job.status === "queued";
  const isSucceeded = job.status === "succeeded";
  const isFailed = job.status === "failed";
  const isActive = isRunning || isQueued;

  const metrics = useMemo(() => parseMetrics(job.metrics_summary), [job.metrics_summary]);

  // 从 Socket.IO connectionStore 收集实时 loss 数据点
  const liveMetrics = useConnectionStore((s) => s.metrics);
  const liveLossHistory = useMemo(() => {
    const jobMetrics = liveMetrics.filter((m) => m.jobId === job.id);
    if (jobMetrics.length < 2) return metrics.lossHistory;
    return jobMetrics.map((m, i) => ({
      epoch: typeof m.t === "number" ? m.t : i,
      value: m.loss,
    }));
  }, [liveMetrics, job.id, metrics.lossHistory]);

  // 订阅 Socket.IO 任务房间以接收实时指标
  useEffect(() => {
    connectSocket();
    subscribeJob(job.id);
    return () => {
      unsubscribeJob(job.id);
    };
  }, [job.id]);

  const [cancelling, setCancelling] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [logsOpen, setLogsOpen] = useState(false);
  const [logsLoading, setLogsLoading] = useState(false);
  const [logLines, setLogLines] = useState<string[]>([]);
  const [checkpointsOpen, setCheckpointsOpen] = useState(false);
  const [checkpointsLoading, setCheckpointsLoading] = useState(false);
  const [checkpointData, setCheckpointData] = useState<{
    storage?: string;
    current_key?: string;
    checkpoints?: Array<{ filename: string; storage_key?: string; uri?: string }>;
  } | null>(null);

  const modelName = `${projectSlug}-${versionId.slice(0, 6)}-rfdetr-small-t1`;
  const modelType = "Roboflow RF-DETR Object Detection (Small)";

  async function handleCancel() {
    setCancelling(true);
    try {
      // 后端控制面：cancel 走有状态迁移约束的 control 接口
      const res = await controlJob(job.id, "cancel");
      onJobChanged?.(res.job);
      toast.success("训练已取消");
    } catch {
      toast.error("取消失败");
    } finally {
      setCancelling(false);
    }
  }

  async function handleEarlyStop() {
    setStopping(true);
    try {
      const updated = await patchJob(job.id, { status: "succeeded" });
      toast.success("训练已提前停止");
      onJobChanged?.(updated);
    } catch {
      toast.error("操作失败");
    } finally {
      setStopping(false);
    }
  }

  async function handleOpenLogs() {
    setLogsOpen(true);
    setLogsLoading(true);
    try {
      const res = (await readRecentJobLogs(job.id, 100)) as { lines?: string[] };
      setLogLines(Array.isArray(res.lines) ? res.lines : []);
    } catch {
      setLogLines([]);
      toast.error("加载日志失败");
    } finally {
      setLogsLoading(false);
    }
  }

  async function handleOpenCheckpoints() {
    setCheckpointsOpen(true);
    setCheckpointsLoading(true);
    try {
      const res = await listJobCheckpoints(job.id);
      setCheckpointData(res as { storage?: string; current_key?: string; checkpoints?: Array<{ filename: string; storage_key?: string; uri?: string }> });
    } catch {
      setCheckpointData(null);
      toast.error("加载检查点失败");
    } finally {
      setCheckpointsLoading(false);
    }
  }

  const formatDate = (iso: string | null | undefined) => {
    if (!iso) return "";
    try {
      return new Date(iso).toLocaleString("zh-CN", {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return iso;
    }
  };

  const updatedStr = formatDate(job.updated_at);

  const headerLabel = isActive
    ? t("versionDetail.training.trainingTitle")
    : isSucceeded
      ? t("versionDetail.training.trainedModel")
      : t("versionDetail.training.trainingTitle");

  const chipIcon = isRunning ? (
    <i className="fas fa-sync-alt fa-fw fa-spin" />
  ) : isQueued ? (
    <i className="fas fa-clock" />
  ) : isSucceeded ? (
    <i className="fas fa-check fa-fw" />
  ) : (
    <i className="fas fa-exclamation-triangle" />
  );

  const chipColor = isRunning || isQueued
    ? "border-yellow-600"
    : isSucceeded
      ? "border-green-600"
      : "border-red-600";

  return (
    <div data-react="DatasetVersionModelInfo" data-dataset-id={projectSlug} data-version-id={versionId} className="p-6">
      <div className="version-model-info flex flex-col gap-3">

        {/* ── Header row ── */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-col gap-1">
            <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              {headerLabel}
            </span>
            <div className="flex flex-row gap-0.5">
              <div className="flex items-center gap-2">
                <div>
                  <div className={`chip text flex h-5 w-5 flex-none items-center justify-center rounded border text-[10px] ${chipColor}`}>
                    {chipIcon}
                  </div>
                </div>
                <div className="group flex items-center gap-1 text-lg">
                  <span className="truncate font-medium text-primary">{modelName}</span>
                  {isSucceeded && (
                    <button type="button" className="flex-none opacity-0 transition-opacity group-hover:opacity-100" title="Edit model name">
                      <i className="far fa-pencil text-xs text-tertiary hover:text-secondary" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex flex-row items-center gap-2">
            {isActive && (
              <>
                <Button variant="destructive" size="toolbar" className="!px-2" onClick={() => void handleCancel()} disabled={cancelling}>
                  <i className="fa fa-close" />
                  {t("versionDetail.training.cancelTraining")}
                </Button>
                <Button variant="ghost" size="toolbar" onClick={() => void handleEarlyStop()} disabled={stopping}>
                  <i className="fa fa-stop" />
                  {t("versionDetail.training.earlyStop")}
                </Button>
              </>
            )}
            {isSucceeded && (
              <Button variant="secondary" size="toolbar" className="!border-border gap-1">
                <span>{t("versionDetail.training.viewModel")}</span>
                <i className="fas fa-arrow-right" />
              </Button>
            )}
            <Button variant="outline" size="toolbar" className="gap-1" onClick={() => void handleOpenLogs()}>
              <i className="far fa-file-lines" />
              日志
            </Button>
            <Button variant="outline" size="toolbar" className="gap-1" onClick={() => void handleOpenCheckpoints()}>
              <i className="far fa-box-archive" />
              检查点
            </Button>
          </div>
        </div>

        {/* ── Info + Metrics row ── */}
        <div className="gap-0 flex flex-col">
          <div
            className={
              isSucceeded
                ? "rounded-t-lg border-b-0 border-l-1 border-r-1 border-t-1 border-border p-6 xl:p-7"
                : "rounded-lg border-b-1 border-l-1 border-r-1 border-t-1 border-border p-6 xl:p-7"
            }
          >
            <div className="gap-6 xl:flex-row flex flex-col items-start justify-between">
              <ModelInfoGrid modelName={modelName} modelType={modelType} updatedAt={updatedStr} t={t} />
              <MetricsCard metrics={metrics} t={t} />
            </div>

            {/* Graphs (all states) */}
            <GraphsSection metrics={metrics} liveLossHistory={liveLossHistory} isRunning={isRunning} t={t} />
          </div>

          {/* Evaluation upgrade banner (succeeded only) */}
          {isSucceeded && <EvaluationUpgradeBanner t={t} />}
        </div>

        {isFailed && (
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
            <i className="fas fa-exclamation-circle mr-1" />
            训练失败。请检查训练配置或日志。
          </div>
        )}
      </div>

      <Dialog open={logsOpen} onOpenChange={setLogsOpen}>
        <DialogContent className="flex max-h-[75vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
          <DialogHeader className="px-6 py-5">
            <DialogTitle className="flex items-center gap-2 text-base font-semibold">
              <i className="far fa-file-lines text-primary" aria-hidden />
              训练日志
            </DialogTitle>
          </DialogHeader>
          <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-6">
            {logsLoading ? (
              <div className={emptyStateClass}>
            <p className="text-sm text-muted-foreground">加载中…</p>
          </div>
            ) : logLines.length === 0 ? (
              <div className={emptyStateClass}>
            <p className="text-sm text-muted-foreground">暂无日志</p>
          </div>
            ) : (
              <pre className="whitespace-pre-wrap rounded-lg bg-[var(--surface-container-high)] p-4 font-mono text-xs leading-relaxed text-foreground">
                {logLines.join("\n")}
              </pre>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={checkpointsOpen} onOpenChange={setCheckpointsOpen}>
        <DialogContent className="flex max-h-[75vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
          <DialogHeader className="px-6 py-5">
            <DialogTitle className="flex items-center gap-2 text-base font-semibold">
              <i className="far fa-box-archive text-primary" aria-hidden />
              训练检查点
            </DialogTitle>
          </DialogHeader>
          <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-6">
            {checkpointsLoading ? (
              <div className={emptyStateClass}>
            <p className="text-sm text-muted-foreground">加载中…</p>
          </div>
            ) : !checkpointData ? (
              <div className={emptyStateClass}>
            <p className="text-sm text-muted-foreground">暂无检查点</p>
          </div>
            ) : (
              <div className="flex flex-col gap-1.5">
                {checkpointData.storage ? (
                  <p className="mb-2 text-xs text-muted-foreground">
                    存储后端：{checkpointData.storage}
                  </p>
                ) : null}
                {checkpointData.checkpoints && checkpointData.checkpoints.length > 0 ? (
                  checkpointData.checkpoints.map((cp, i) => (
                    <div
                      key={cp.storage_key ?? i}
                      className="flex items-center justify-between gap-2 rounded-lg bg-[var(--surface-container-high)] px-3 py-2 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-foreground">{cp.filename}</p>
                        {cp.storage_key ? (
                          <p className="truncate font-mono text-xs text-muted-foreground">{cp.storage_key}</p>
                        ) : null}
                      </div>
                      {checkpointData.current_key === cp.storage_key ? (
                        <span className={statusBadgeClass("primary")}>
                          当前
                        </span>
                      ) : null}
                    </div>
                  ))
                ) : (
                  <div className={emptyStateClass}>
            <p className="text-sm text-muted-foreground">暂无检查点文件</p>
          </div>
                )}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
