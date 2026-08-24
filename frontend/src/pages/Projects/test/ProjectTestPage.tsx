import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ImageUp, LoaderCircle, Rocket } from "lucide-react";
import { toast } from "sonner";

import { apiErrorMessage, resolveMediaUrl } from "@/api/client";
import { detectImage, type DetectResult } from "@/api/detect";
import {
  runDatasetImageInference,
  runInference,
  type ModelInferenceResult,
} from "@/api/deploy";
import {
  getJobResult,
  listJobs,
  type TrainingJobResult,
} from "@/api/jobs";
import { listModels } from "@/api/models";
import { Button } from "@/components/ui/button";
import { M3Select } from "@/components/ui/select";
import { ScrollAreaFill } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import type { JobItem, ModelFileItem } from "@/types/api";
import { cn } from "@/lib/utils";
import { useProjectDataset } from "../shared/useProjectDataset";
import { useResolveProject } from "../shared/useResolveProject";
import { ProjectEmptyState } from "../shared/ProjectEmptyState";
import { ProjectPageHeader } from "../shared/ProjectPageHeader";

function MetricGauge({
  label,
  value,
  color,
}: {
  label: string;
  value: number;
  color: string;
}) {
  const percentage = value > 1 ? Math.min(100, value) : Math.min(100, value * 100);
  return (
    <div className="flex min-w-[80px] flex-col items-center gap-2">
      <div className="relative size-12">
        <svg className="size-full -rotate-90" viewBox="0 0 48 48">
          <circle cx="24" cy="24" r="20" fill="none" stroke="var(--surface-container-highest)" strokeWidth="5" />
          <circle
            cx="24"
            cy="24"
            r="20"
            fill="none"
            stroke={color}
            strokeWidth="5"
            strokeDasharray={`${percentage * 1.256} 125.6`}
            strokeLinecap="round"
          />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center font-mono text-[11px] font-semibold">
          {percentage.toFixed(0)}
        </span>
      </div>
      <span className="text-center text-[11px] leading-tight text-muted-foreground">{label}</span>
    </div>
  );
}

function metricValue(source: Record<string, unknown>, ...keys: string[]): number {
  for (const key of keys) {
    const value = source[key];
    if (typeof value === "number" && Number.isFinite(value)) return value;
  }
  return 0;
}

function outputModelId(job: JobItem): string | null {
  const snapshot = job.metrics_summary ?? {};
  if (typeof snapshot.output_model_id === "string") return snapshot.output_model_id;
  const finalMetrics = snapshot.final_metrics;
  if (finalMetrics && typeof finalMetrics === "object") {
    const nested = (finalMetrics as Record<string, unknown>).output_model_id;
    if (typeof nested === "string") return nested;
  }
  return null;
}

function modelDescription(job: JobItem | null): string {
  const hyperparams = job?.hyperparams ?? {};
  const rawSpec = hyperparams.task_spec;
  if (!rawSpec || typeof rawSpec !== "object") return "ONNX Runtime";
  const spec = rawSpec as Record<string, unknown>;
  const model = spec.model && typeof spec.model === "object"
    ? (spec.model as Record<string, unknown>)
    : {};
  const task = typeof spec.task_type === "string" ? spec.task_type : "model";
  const modelName = typeof model.name === "string" ? model.name : "model";
  return `${modelName} · ${task}`;
}

export function ProjectTestPage() {
  const { t } = useTranslation("projects");
  const { projectSlug } = useParams<{ projectSlug: string }>();
  const [search] = useSearchParams();
  const workspace = search.get("workspace") ?? "";
  const requestedJobId = search.get("job") ?? "";
  const requestedModelId = search.get("model") ?? "";
  const { project, loading: projectLoading } = useResolveProject(projectSlug);
  const dataset = useProjectDataset(projectSlug);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [jobs, setJobs] = useState<JobItem[]>([]);
  const [projectModels, setProjectModels] = useState<ModelFileItem[]>([]);
  const [jobsLoaded, setJobsLoaded] = useState(false);
  const [selectedJobId, setSelectedJobId] = useState(requestedJobId);
  const [jobResult, setJobResult] = useState<TrainingJobResult | null>(null);
  const [confidence, setConfidence] = useState(25);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [activeSampleUrl, setActiveSampleUrl] = useState("");
  const [inference, setInference] = useState<ModelInferenceResult | null>(null);
  const [running, setRunning] = useState(false);
  const [detectResult, setDetectResult] = useState<DetectResult | null>(null);
  const [detectRunning, setDetectRunning] = useState(false);

  const samples = useMemo(
    () =>
      dataset.images.slice(0, 4).map((image) => ({
        id: image.id,
        url: image.previewUrl ? resolveMediaUrl(image.previewUrl) : "",
      })),
    [dataset.images],
  );
  const uploadPreview = useMemo(
    () => (selectedFile ? URL.createObjectURL(selectedFile) : ""),
    [selectedFile],
  );
  const displayedImage = uploadPreview || activeSampleUrl;
  const activeSampleId =
    samples.find((sample) => sample.url === activeSampleUrl)?.id ?? "";

  useEffect(
    () => () => {
      if (uploadPreview) URL.revokeObjectURL(uploadPreview);
    },
    [uploadPreview],
  );

  useEffect(() => {
    if (!project) return;
    let cancelled = false;
    void Promise.all([
      listJobs({ project_id: Number(project.id) }),
      listModels(Number(project.id)),
    ])
      .then(([items, models]) => {
        if (cancelled) return;
        const succeeded = items.filter((job) => job.status === "succeeded");
        setJobs(succeeded);
        setProjectModels(models);
        setSelectedJobId((current) => {
          if (current) return current;
          const requested = succeeded.find(
            (job) => outputModelId(job) === requestedModelId,
          );
          return requested?.id ?? succeeded[0]?.id ?? "";
        });
      })
      .catch((error) => toast.error(apiErrorMessage(error, "加载训练结果失败")))
      .finally(() => {
        if (!cancelled) setJobsLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [project, requestedModelId]);

  useEffect(() => {
    if (!selectedJobId) return;
    let cancelled = false;
    void getJobResult(selectedJobId)
      .then((value) => {
        if (!cancelled) setJobResult(value);
      })
      .catch((error) => toast.error(apiErrorMessage(error, "读取测试指标失败")))
    return () => {
      cancelled = true;
    };
  }, [selectedJobId]);

  useEffect(() => {
    if (!activeSampleUrl && samples[0]?.url) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setActiveSampleUrl(samples[0].url);
    }
  }, [activeSampleUrl, samples]);

  const selectedJob = useMemo(
    () => jobs.find((job) => job.id === selectedJobId) ?? null,
    [jobs, selectedJobId],
  );
  const requestedModel = useMemo(
    () => projectModels.find((model) => model.id === requestedModelId) ?? null,
    [projectModels, requestedModelId],
  );
  const modelId = jobResult?.output_model?.id ?? requestedModelId;
  const deploymentReady =
    jobResult?.deployment_ready ??
    Boolean(requestedModel?.filename.toLowerCase().endsWith(".onnx"));
  const metrics = jobResult?.test_results ?? {};
  const metricSummary = {
    mAP50: metricValue(metrics, "mAP50", "map50", "map"),
    precision: metricValue(metrics, "precision"),
    recall: metricValue(metrics, "recall"),
  };

  function chooseFile(file: File | null) {
    setSelectedFile(file);
    setActiveSampleUrl("");
    setInference(null);
  }

  async function infer(file: File) {
    if (!modelId) {
      toast.error("当前训练结果没有可测试的 ONNX 模型");
      return;
    }
    setRunning(true);
    try {
      setInference(await runInference(file, modelId, confidence / 100));
      toast.success("模型测试完成");
    } catch (error) {
      toast.error(apiErrorMessage(error, "模型测试失败"));
    } finally {
      setRunning(false);
    }
  }

  async function inferCurrent() {
    if (selectedFile) {
      await infer(selectedFile);
      return;
    }
    if (!activeSampleUrl) {
      fileInputRef.current?.click();
      return;
    }
    if (activeSampleId) {
      if (!modelId) {
        toast.error("当前训练结果没有可测试的 ONNX 模型");
        return;
      }
      setRunning(true);
      try {
        setInference(
          await runDatasetImageInference(
            activeSampleId,
            modelId,
            confidence / 100,
          ),
        );
        toast.success("模型测试完成");
      } catch (error) {
        toast.error(apiErrorMessage(error, "模型测试失败"));
      } finally {
        setRunning(false);
      }
      return;
    }
    try {
      const response = await fetch(activeSampleUrl);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const blob = await response.blob();
      await infer(new File([blob], "project-test-image.jpg", { type: blob.type }));
    } catch (error) {
      toast.error(apiErrorMessage(error, "读取测试图片失败"));
    }
  }

  async function handleDetect() {
    let file: File | null = selectedFile;
    if (!file && activeSampleUrl) {
      try {
        const response = await fetch(activeSampleUrl);
        if (response.ok) {
          const blob = await response.blob();
          file = new File([blob], "detect-image.jpg", { type: blob.type });
        }
      } catch {
        file = null;
      }
    }
    if (!file) {
      toast.error("请先选择或上传一张测试图片");
      return;
    }
    setDetectRunning(true);
    try {
      const result = await detectImage(file);
      setDetectResult(result);
      toast.success(result.stub ? "快速检测完成（模拟结果）" : "快速检测完成");
    } catch (error) {
      toast.error(apiErrorMessage(error, "快速检测失败"));
    } finally {
      setDetectRunning(false);
    }
  }

  if (projectLoading || !projectSlug) {
    return (
      <div className="flex h-full items-center justify-center p-8">
        <Skeleton className="h-64 w-full max-w-4xl" />
      </div>
    );
  }

  if (jobsLoaded && jobs.length === 0 && !requestedModelId) {
    return (
      <>
        <ProjectPageHeader icon="far fa-chart-bar" title={t("test.title")} />
        <ProjectEmptyState
          variant="hero"
          iconClassName="far fa-chart-bar"
          title={t("test.emptyTitle")}
          description={t("test.emptyDescription")}
          actions={
            <Button size="toolbar" asChild>
              <Link to={`/projects/${projectSlug}/train?workspace=${workspace}`}>
                <i className="far fa-bolt" />
                {t("test.goToTrain")}
              </Link>
            </Button>
          }
        />
      </>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-[var(--surface-container-lowest)]">
      <ProjectPageHeader icon="far fa-chart-bar" title={t("test.title")} />
      <ScrollAreaFill>
        <div className="flex flex-col gap-6 p-4 md:p-6">
          <div className="flex flex-wrap items-end gap-4">
            <div className="min-w-64 flex-1">
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                {t("test.selectModel")}
              </label>
              <M3Select
                value={selectedJobId}
                onValueChange={(jobId) => {
                  setSelectedJobId(jobId);
                  setJobResult(null);
                  setInference(null);
                }}
                placeholder="选择已完成的训练任务"
                options={jobs.map((job) => ({ value: job.id, label: job.name }))}
              />
            </div>
            <p className="text-xs text-muted-foreground">
              <strong className="text-foreground">{project?.name ?? projectSlug}</strong>
              <span className="mx-2">·</span>
              测试集 {dataset.serverImageTotal ?? dataset.images.length} 张图片
            </p>
          </div>

          <section className="rounded-xl border border-white/[0.06] bg-[var(--surface-container)] px-6 py-5 shadow-none">
            <div className="flex flex-col gap-5 lg:flex-row lg:items-center">
              <div className="min-w-0 flex-1">
                <p className="text-xs text-muted-foreground">模型</p>
                <p className="truncate text-sm font-medium">
                  {jobResult?.output_model?.filename ??
                    requestedModel?.filename ??
                    selectedJob?.name ??
                    modelId}
                </p>
                <p className="mt-2 text-xs text-muted-foreground">
                  {modelDescription(selectedJob)}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-6 rounded-2xl bg-[var(--surface-container-high)] px-4 py-3">
                <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  验证集指标
                </span>
                <MetricGauge label="mAP50" value={metricSummary.mAP50} color="var(--primary)" />
                <MetricGauge label="Precision" value={metricSummary.precision} color="#38bdf8" />
                <MetricGauge label="Recall" value={metricSummary.recall} color="#fbbf24" />
              </div>
            </div>
          </section>

          <div className="grid min-h-[520px] gap-4 lg:grid-cols-[180px_minmax(0,1fr)_280px]">
            <aside className="flex flex-row gap-2 overflow-x-auto lg:flex-col">
              {samples.map((sample) => (
                <button
                  key={sample.id}
                  type="button"
                  className={cn(
                    "relative aspect-[4/3] w-24 shrink-0 overflow-hidden rounded-xl ring-2 lg:w-full",
                    activeSampleUrl === sample.url && !selectedFile
                      ? "ring-primary"
                      : "ring-transparent hover:ring-[var(--outline-variant)]",
                  )}
                  onClick={() => {
                    setSelectedFile(null);
                    setActiveSampleUrl(sample.url);
                    setInference(null);
                  }}
                >
                  <img src={sample.url} alt="测试样本" className="size-full object-cover" />
                </button>
              ))}
              <input
                ref={fileInputRef}
                className="hidden"
                type="file"
                accept="image/jpeg,image/png,image/webp,image/bmp"
                onChange={(event) => chooseFile(event.target.files?.[0] ?? null)}
              />
              <Button variant="outline" size="sm" onClick={() => fileInputRef.current?.click()}>
                <ImageUp className="size-4" />
                上传图片
              </Button>
            </aside>

            <section className="flex min-h-[480px] items-center justify-center overflow-hidden rounded-2xl bg-black/90 p-3">
              {displayedImage ? (
                <div className="relative inline-block max-h-full max-w-full">
                  <img
                    src={displayedImage}
                    alt="模型测试"
                    className="block max-h-[620px] max-w-full object-contain"
                  />
                  {inference?.predictions.map((prediction, index) =>
                    prediction.bbox ? (
                      <div
                        key={`${prediction.class_id}-${index}`}
                        className="absolute border-2 border-lime-400"
                        style={{
                          left: `${(prediction.bbox.x / inference.image.width) * 100}%`,
                          top: `${(prediction.bbox.y / inference.image.height) * 100}%`,
                          width: `${(prediction.bbox.width / inference.image.width) * 100}%`,
                          height: `${(prediction.bbox.height / inference.image.height) * 100}%`,
                        }}
                      >
                        <span className="absolute left-0 top-0 whitespace-nowrap bg-lime-400 px-1 text-[10px] text-black">
                          {prediction.class_name} {(prediction.confidence * 100).toFixed(1)}%
                        </span>
                      </div>
                    ) : null,
                  )}
                  {inference ? (
                    <span className="absolute bottom-2 right-2 rounded-full bg-black/70 px-3 py-1 text-xs text-white">
                      {inference.predictions.length} 个目标
                    </span>
                  ) : null}
                </div>
              ) : (
                <div className="text-center text-sm text-white/60">
                  上传图片或选择项目测试样本
                </div>
              )}
            </section>

            <aside className="flex flex-col gap-4">
              <section className="rounded-xl border border-white/[0.06] bg-[var(--surface-container)] p-5 shadow-none">
                <label className="flex justify-between text-xs">
                  <span className="text-muted-foreground">置信度阈值</span>
                  <span className="font-mono">{confidence}%</span>
                </label>
                <input
                  type="range"
                  className="mt-3 w-full accent-primary"
                  min={1}
                  max={99}
                  value={confidence}
                  onChange={(event) => setConfidence(Number(event.target.value))}
                />
                <Button
                  className="mt-4 w-full"
                  disabled={!displayedImage || !modelId || running}
                  onClick={() => void inferCurrent()}
                >
                  {running ? <LoaderCircle className="size-4 animate-spin" /> : <ImageUp className="size-4" />}
                  {running ? "测试中" : "运行模型测试"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="mt-2 w-full gap-1.5"
                  disabled={!displayedImage || detectRunning}
                  onClick={() => void handleDetect()}
                >
                  {detectRunning ? <LoaderCircle className="size-4 animate-spin" /> : <Rocket className="size-4" />}
                  {detectRunning ? "检测中…" : "快速检测（无需模型）"}
                </Button>
              </section>

              <section className="flex min-h-48 flex-1 flex-col rounded-xl border border-white/[0.06] bg-[var(--surface-container)] p-5 shadow-none">
                <h3 className="mb-3 text-sm font-semibold">真实输出</h3>
                <ScrollAreaFill className="min-h-0 flex-1 rounded-xl bg-[var(--surface-container-high)]">
                  <pre className="whitespace-pre-wrap break-all p-3 font-mono text-[11px]">
                    {JSON.stringify(
                      inference ?? {
                        predictions: [],
                        model_id: modelId || null,
                        message: "运行测试后显示模型真实输出",
                      },
                      null,
                      2,
                    )}
                  </pre>
                </ScrollAreaFill>
                {detectResult ? (
                  <div className="mt-3 flex flex-col gap-1.5">
                    <p className="text-xs font-medium text-muted-foreground">
                      快速检测 · {detectResult.filename}
                      {detectResult.stub ? " · 模拟" : ""}
                    </p>
                    {detectResult.detections.length === 0 ? (
                      <p className="text-xs text-muted-foreground">未检测到目标</p>
                    ) : (
                      detectResult.detections.map((d, i) => (
                        <div
                          key={i}
                          className="flex items-center justify-between rounded-md bg-[var(--surface-container-high)] px-3 py-1.5 text-xs"
                        >
                          <span className="font-medium text-foreground">{d.label}</span>
                          <span className="font-mono text-muted-foreground">
                            {Math.round(d.confidence * 100)}%
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                ) : null}
                {inference ? (
                  <p className="mt-2 text-xs text-muted-foreground">
                    推理耗时 {inference.latency_ms} ms · {inference.runtime}
                  </p>
                ) : null}
              </section>
            </aside>
          </div>

          {jobResult?.artifacts.length ? (
            <section className="rounded-xl border border-[var(--outline-variant)] p-5 shadow-none">
              <h2 className="text-sm font-medium">训练产物</h2>
              <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {jobResult.artifacts.map((artifact) => (
                  <div key={artifact.storage_key ?? artifact.name} className="rounded-md bg-muted/40 px-3 py-2 text-xs">
                    <p className="truncate font-medium">{artifact.name}</p>
                    <p className="text-muted-foreground">{artifact.kind}</p>
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          <div className="flex justify-end border-t border-[var(--divider)] pt-5">
            <Button size="lg" disabled={!deploymentReady || !modelId} asChild={Boolean(deploymentReady && modelId)}>
              {deploymentReady && modelId ? (
                <Link
                  to={`/projects/${projectSlug}/deploy?workspace=${workspace}&model=${modelId}${selectedJobId ? `&job=${selectedJobId}` : ""}`}
                >
                  <Rocket className="size-4" />
                  部署
                </Link>
              ) : (
                <span>
                  <Rocket className="size-4" />
                  暂无可部署 ONNX
                </span>
              )}
            </Button>
          </div>
        </div>
      </ScrollAreaFill>
    </div>
  );
}
