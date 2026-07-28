import { useEffect, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { M3Select } from "@/components/ui/select";
import { ScrollAreaFill } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import type { JobItem } from "@/types/api";
import { listJobs } from "@/api/jobs";
import { useProjectVersions } from "../versions/useProjectVersions";
import { useProjectDataset } from "../shared/useProjectDataset";
import { useHydrateProjectVersions } from "../versions/useHydrateProjectVersions";
import { resolveMediaUrl } from "@/api/client";
import { useResolveProject } from "../shared/useResolveProject";
import { ProjectEmptyState } from "../shared/ProjectEmptyState";
import { ProjectPageHeader } from "../shared/ProjectPageHeader";

function MetricBar({ label, value, color }: { label: string; value: number; color: string }) {
  const normalized = value > 1 ? value / 100 : value;
  const pct = Math.min(100, Math.max(0, normalized * 100));
  return (
    <div className="flex items-center gap-2">
      <div className="relative h-16 w-2">
        <div className="flex-shrink-0 rounded-full relative bg-card ring-1 ring-[var(--outline-variant)] h-full w-full">
          <div
            className="rounded-full ring-1 ring-offset-0 absolute bottom-0 w-full"
            style={{ height: `${pct}%`, backgroundColor: color }}
          />
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-[11px] leading-none text-muted-foreground">{label}</span>
        <span className="font-mono text-[11px] font-medium leading-none text-foreground">
          {(normalized * 100).toFixed(1)}%
        </span>
      </div>
    </div>
  );
}

export function ProjectTestPage() {
  const { projectSlug } = useParams<{ projectSlug: string }>();
  const [search] = useSearchParams();
  const ws = search.get("workspace") ?? "";

  const { project, loading: projectLoading, workspaceSlug } = useResolveProject(projectSlug);
  const dataset = useProjectDataset(projectSlug);
  useHydrateProjectVersions(projectSlug, workspaceSlug);
  const { versions, loading: versionsLoading } = useProjectVersions(projectSlug);

  const [trainingJobs, setTrainingJobs] = useState<JobItem[]>([]);
  const [jobsLoaded, setJobsLoaded] = useState(false);
  const jobsLoading = versionsLoading || !jobsLoaded;
  const [selectedModelId, setSelectedModelId] = useState<string>("");

  const [confidence, setConfidence] = useState(50);
  const [opacity, setOpacity] = useState(75);
  const [labelMode, setLabelMode] = useState("predictions");

  const testImages = useMemo(() => {
    const sampleImages = dataset.images.slice(0, 2);
    return sampleImages.map((img) => ({
      id: img.id,
      url: img.previewUrl ? resolveMediaUrl(img.previewUrl) : "",
    }));
  }, [dataset.images]);

  const [activeImageUrl, setActiveImageUrl] = useState<string>(
    () => testImages[0]?.url ?? "",
  );

  useEffect(() => {
    if (versionsLoading) return;
    let cancelled = false;
    void (async () => {
      try {
        const versionIds = versions.map((v) => v.id);
        let allJobs: JobItem[] = [];

        if (versionIds.length > 0) {
          for (const vid of versionIds.slice(0, 5)) {
            if (cancelled) return;
            const batch = await listJobs({ version_id: vid });
            allJobs = allJobs.concat(
              batch.filter((j) => !allJobs.some((e) => e.id === j.id)),
            );
          }
          if (allJobs.length === 0) {
            const all = await listJobs();
            allJobs = all.filter(
              (j) =>
                j.status === "succeeded" &&
                projectSlug &&
                j.name.includes(projectSlug),
            );
          }
        } else {
          allJobs = await listJobs();
          if (projectSlug) {
            allJobs = allJobs.filter((j) => j.name.includes(projectSlug));
          }
        }

        if (!cancelled) {
          const succeeded = allJobs.filter((j) => j.status === "succeeded");
          setTrainingJobs(succeeded);
          if (!selectedModelId && succeeded.length > 0 && succeeded[0]) {
            setSelectedModelId(succeeded[0].id);
          }
        }
      } catch {
        // ignore
      } finally {
        if (!cancelled) setJobsLoaded(true);
      }
    })();
    return () => { cancelled = true; };
  }, [versionsLoading, versions.length, projectSlug]);

  const selectedJob = useMemo(
    () => trainingJobs.find((j) => j.id === selectedModelId) ?? null,
    [trainingJobs, selectedModelId],
  );

  const metrics = useMemo(() => {
    const snap: Record<string, unknown> = selectedJob?.metrics_summary ?? {};
    return {
      mAP50: typeof snap.mAP50 === "number" ? snap.mAP50 : (typeof snap.map === "number" ? snap.map : 0),
      precision: typeof snap.precision === "number" ? snap.precision : 0,
      recall: typeof snap.recall === "number" ? snap.recall : 0,
    };
  }, [selectedJob?.metrics_summary]);

  const modelName = selectedJob?.name ?? `${projectSlug}-model`;
  const modelType = "Roboflow RF-DETR Object Detection (Small)";

  if (projectLoading || !projectSlug) {
    return (
      <div className="flex h-full items-center justify-center p-8">
        <Skeleton className="h-64 w-full max-w-3xl" />
      </div>
    );
  }

  if (false && jobsLoaded && trainingJobs.length === 0) {
    return (
      <>
        <ProjectPageHeader icon="far fa-chart-bar" title="测试" />
        <ProjectEmptyState
          variant="hero"
          iconClassName="far fa-chart-bar"
          title="暂无已训练模型"
          description="训练完成后可在此页面测试和部署模型。请先前往训练页面训练一个模型。"
          actions={
            <Button size="toolbar" className="gap-2" asChild>
              <Link to={`/projects/${projectSlug}/train?workspace=${ws}`}>
                <i className="far fa-bolt" aria-hidden />
                前往训练
              </Link>
            </Button>
          }
        />
      </>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <ProjectPageHeader icon="far fa-chart-bar" title="测试" />
      <div className="min-h-0 flex-1 overflow-hidden">
      <ScrollAreaFill>
        <div className="flex flex-col gap-4 p-4">

          {/* Model selector */}
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium text-foreground">选择模型</span>
            <M3Select
              value={selectedModelId}
              onValueChange={setSelectedModelId}
              placeholder="选择模型..."
              options={
                jobsLoading
                  ? []
                  : trainingJobs.map((j) => ({ value: j.id, label: j.name }))
              }
            />
          </div>

          {/* Main content */}
          <div className="rounded-xl border border-white/[0.06] bg-[var(--surface-container)] shadow-none overflow-hidden">

            {/* Top info bar */}
            <div className="flex flex-col items-start justify-between gap-4 border-b border-white/[0.06] p-5 lg:flex-row lg:items-center">
              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="w-24 flex-none text-sm font-medium text-muted-foreground">训练来源:</span>
                  <span className="text-sm text-foreground flex items-center gap-2">
                    {project?.name ?? projectSlug}
                    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-container-high)] px-2 py-0.5 text-[11px] text-muted-foreground">
                      {dataset.serverImageTotal ?? dataset.images.length} 张图片
                    </span>
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="w-24 flex-none text-sm font-medium text-muted-foreground">模型类型:</span>
                  <span className="text-sm text-foreground">{modelType}</span>
                </div>
              </div>

              <div className="rounded-lg border border-white/[0.06] bg-[var(--surface-container-high)] p-4">
                <div className="flex items-center justify-between gap-8 mb-3">
                  <span className="text-sm font-medium text-foreground">指标</span>
                  <button type="button" className="text-xs font-medium text-primary hover:underline">
                    查看模型图表
                  </button>
                </div>
                <div className="flex flex-row flex-wrap gap-x-6 gap-y-3">
                  <MetricBar label="mAP@50" value={metrics.mAP50} color="#a78bfa" />
                  <MetricBar label="Precision" value={metrics.precision} color="#38bdf8" />
                  <MetricBar label="Recall" value={metrics.recall} color="#fbbf24" />
                </div>
              </div>
            </div>

            {/* Body: sidebar + canvas + panel */}
            <div className="flex flex-col lg:flex-row">

              {/* Left sidebar */}
              <div className="flex w-full flex-col border-r border-white/[0.06] sm:flex-row lg:w-48 lg:flex-col xl:w-60">
                <div className="flex w-full flex-col gap-3 border-b border-white/[0.06] px-4 py-3">
                  <p className="text-sm font-medium text-foreground">测试集</p>
                  <div className="flex gap-2">
                    {testImages.map((img) => (
                      <div
                        key={img.id}
                        role="button"
                        tabIndex={0}
                        className={`relative aspect-[4/3] min-w-0 flex-1 cursor-pointer overflow-hidden rounded-md bg-[var(--surface-container-high)] hover:opacity-90 ${
                          activeImageUrl === img.url ? "ring-2 ring-primary" : ""
                        }`}
                        onClick={() => setActiveImageUrl(img.url)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") setActiveImageUrl(img.url);
                        }}
                      >
                        {img.url ? (
                          <img src={img.url} alt="" className="absolute inset-0 h-full w-full object-cover" />
                        ) : (
                          <div className="flex size-full items-center justify-center text-muted-foreground">
                            <i className="far fa-image" aria-hidden />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                  <Link
                    to={`/projects/${projectSlug}/dataset?workspace=${ws}`}
                    className="inline-flex w-max items-center gap-1 self-end text-xs text-primary hover:underline"
                  >
                    查看测试集
                    <i className="far fa-arrow-right text-[9px]" />
                  </Link>
                </div>

                <div className="flex flex-col gap-3 p-4">
                  <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-white/[0.08] bg-[var(--surface-container)]/40 px-4 py-5">
                    <span className="text-sm font-medium text-foreground">拖拽文件至此</span>
                    <input id="rfWidgetReactFileInput" type="file" hidden accept="image/*" />
                    <Button size="toolbar" variant="secondary" className="gap-1">
                      <i className="far fa-plus" />
                      选择文件
                    </Button>
                  </div>
                  <form
                    id="inferUrlForm"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const input = e.currentTarget.querySelector("input");
                      if (input?.value) setActiveImageUrl(input.value);
                    }}
                  >
                    <div className="flex w-full flex-col gap-2">
                      <Input
                        placeholder="图片或 YouTube URL..."
                      />
                    </div>
                  </form>
                </div>

                <div className="flex flex-col gap-2 border-t border-white/[0.06] p-4">
                  <p className="text-sm font-medium text-foreground">尝试使用:</p>
                  <Button variant="secondary" size="toolbar" className="w-full gap-1.5">
                    <i className="far fa-webcam" />
                    摄像头
                  </Button>
                  <Button variant="secondary" size="toolbar" className="w-full gap-1.5">
                    <i className="far fa-code" />
                    本地设备
                  </Button>
                </div>
              </div>

              {/* Center: image canvas */}
              <div className="relative min-h-[500px] min-w-0 flex-1 overflow-hidden bg-black">
                {activeImageUrl ? (
                  <div className="relative flex h-full items-center justify-center">
                    <img
                      src={activeImageUrl}
                      alt="Inference"
                      style={{ objectFit: "contain", maxHeight: "100%", maxWidth: "100%" }}
                    />
                  </div>
                ) : (
                  <div className="absolute inset-0 grid place-items-center px-4 text-center">
                    <p className="text-lg font-medium text-muted-foreground">
                      在此模型上测试图片、视频或摄像头
                    </p>
                  </div>
                )}
                <div className="absolute bottom-4 right-4 font-mono text-sm text-white/60">
                  0 个对象检测到
                </div>
              </div>

              {/* Right panel */}
              <div className="flex w-full flex-col border-l border-white/[0.06] md:flex-none lg:w-48 xl:w-60">
                <div className="flex flex-col gap-4 border-b border-white/[0.06] p-4">
                  <p className="text-sm font-medium text-foreground">模型可视化</p>
                  <div className="flex flex-col gap-3">
                    <div className="text-xs">
                      <label className="flex justify-between text-muted-foreground">
                        <span>置信度阈值:</span>
                        <span className="font-mono">{confidence}%</span>
                      </label>
                      <input
                        type="range"
                        className="w-full"
                        min={1}
                        max={99}
                        value={confidence}
                        onChange={(e) => setConfidence(Number(e.target.value))}
                      />
                    </div>
                    <div className="text-xs">
                      <label className="flex justify-between text-muted-foreground">
                        <span>不透明度:</span>
                        <span className="font-mono">{opacity}%</span>
                      </label>
                      <input
                        type="range"
                        className="w-full"
                        min={1}
                        max={99}
                        value={opacity}
                        onChange={(e) => setOpacity(Number(e.target.value))}
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <span className="text-xs font-medium text-muted-foreground">标签显示:</span>
                      <M3Select
                        value={labelMode}
                        onValueChange={setLabelMode}
                        options={[
                          { value: "predictions", label: "显示置信度" },
                          { value: "predictions-with-labels", label: "显示标签" },
                          { value: "boxes", label: "仅显示边框" },
                          { value: "censor", label: "隐藏检测结果" },
                        ]}
                      />
                    </div>
                    <div className="flex items-center gap-2 text-xs text-foreground">
                      <Checkbox id="showGroundTruth" />
                      <label htmlFor="showGroundTruth" className="font-medium">显示真值标注</label>
                    </div>
                  </div>
                </div>

                <div className="flex h-[150px] w-full flex-1 flex-shrink flex-col gap-2 overflow-auto p-4">
                  <p className="text-sm font-medium text-foreground">输出</p>
                  <pre className="w-full rounded-lg bg-[var(--surface-container-high)] p-3 font-mono text-[11px] text-muted-foreground">
{`{
  "predictions": [],
  "image": {
    "width": 525,
    "height": 700
  },
  "model": "${modelName}"
}`}
                  </pre>
                </div>
              </div>
            </div>
          </div>
        </div>
      </ScrollAreaFill>
    </div>
    </div>
  );
}
