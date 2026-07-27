import { useEffect, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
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

/* ------------------------------------------------------------------ */
/*  Metric bar                                                         */
/* ------------------------------------------------------------------ */

function MetricBar({ label, value, color }: { label: string; value: number; color: string }) {
  const normalized = value > 1 ? value / 100 : value;
  const pct = Math.min(100, Math.max(0, normalized * 100));
  return (
    <div className="flex items-center gap-2">
      <div className="relative h-7 w-2">
        <div className="flex-shrink-0 rounded-full relative bg-card ring-1 ring-[var(--outline-variant)] h-9 w-2 !h-full">
          <div
            className="h-full rounded-full ring-1 ring-offset-0"
            style={{
              height: `${pct}%`,
              position: "absolute",
              bottom: 0,
              width: "100%",
              backgroundColor: color,
            }}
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

/* ------------------------------------------------------------------ */
/*  Page                                                               */
/* ------------------------------------------------------------------ */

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

  // 加载已完成的训练任务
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
  // eslint-disable-next-line react-hooks/exhaustive-deps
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

  // ── Loading skeleton ──
  if (projectLoading || !projectSlug) {
    return (
      <div className="flex h-full items-center justify-center p-8">
        <Skeleton className="h-64 w-full max-w-3xl" />
      </div>
    );
  }

  // ── Empty state: no trained models ──
  if (jobsLoaded && trainingJobs.length === 0) {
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

  // ── Main test page ──
  return (
    <div className="flex h-full min-h-0 flex-col">
      <ProjectPageHeader icon="far fa-chart-bar" title="测试" />
      <div className="min-h-0 flex-1 overflow-hidden">
      <ScrollAreaFill>
        <div className="flex flex-col gap-4 p-4">

          {/* ── Model selector ── */}
          <div className="flex w-full min-w-0 flex-col gap-2 text-sm">
            <span className="text-sm font-medium text-secondary">Switch Model:</span>
            <select
              className="btn2 secondary medium w-full min-w-0 max-w-full cursor-pointer overflow-hidden"
              value={selectedModelId}
              onChange={(e) => setSelectedModelId(e.target.value)}
            >
              {jobsLoading ? (
                <option>Loading...</option>
              ) : (
                trainingJobs.map((j) => (
                  <option key={j.id} value={j.id}>
                    /{j.name}
                  </option>
                ))
              )}
            </select>
          </div>

          {/* ── Main card ── */}
          <div className="overflow-hidden rounded-lg border border-[var(--outline-variant)] bg-card shadow-sm">

            {/* Top info bar */}
            <div className="flex flex-col items-start justify-between gap-4 border-b border-[var(--outline-variant)] p-4 lg:flex-row lg:items-center">
              <div className="flex flex-col gap-1.5">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="w-24 flex-none text-sm font-medium text-secondary">Trained On:</span>
                  <span className="text-sm text-foreground">
                    <span className="flex items-center gap-2">
                      <span>{project?.name ?? projectSlug}</span>
                      <span className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--outline-variant)] bg-[var(--surface-container-low)] px-2 py-0.5 text-[11px] text-muted-foreground">
                        <span>{dataset.serverImageTotal ?? dataset.images.length} images</span>
                        <i className="far fa-arrow-up-right text-[10px]" />
                      </span>
                    </span>
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="w-24 flex-none text-sm font-medium text-secondary">Model Type:</span>
                  <span className="text-sm text-foreground">{modelType}</span>
                </div>
              </div>

              {/* Metrics card */}
              <div className="flex flex-col gap-3 rounded-lg border border-[var(--outline-variant)] bg-[var(--surface-container-low)] p-4">
                <div className="flex items-center justify-between gap-8">
                  <div className="flex items-center gap-1">
                    <span className="text-sm font-medium text-foreground">Metrics</span>
                    <i className="far fa-question-circle text-xs text-muted-foreground"
                      title="Metrics are calculated on the test set using the confidence threshold that maximizes F1 score."
                    />
                  </div>
                  <button type="button" className="flex items-center gap-1 text-xs font-medium text-purple-600 hover:underline">
                    <span>View Model Graphs</span>
                    <i className="far fa-arrow-up-right text-[10px]" />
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
              <div className="flex w-full flex-col border-r border-[var(--outline-variant)] sm:flex-row lg:w-48 lg:flex-col xl:w-60">
                {/* Test set samples */}
                <div className="flex w-full flex-col gap-3 border-b border-[var(--outline-variant)] px-4 py-3">
                  <p className="text-sm font-medium text-foreground">Test Set</p>
                  <div className="flex gap-2">
                    {testImages.map((img) => (
                      <div
                        key={img.id}
                        role="button"
                        tabIndex={0}
                        className={`relative aspect-[4/3] min-w-0 flex-1 cursor-pointer overflow-hidden rounded-md bg-[var(--surface-container-high)] shadow-sm hover:opacity-90 ${
                          activeImageUrl === img.url ? "ring-2 ring-purple-500" : ""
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
                    className="inline-flex w-max items-center gap-1 self-end text-xs text-purple-600 hover:underline"
                  >
                    <span>View Test Set</span>
                    <i className="far fa-arrow-right text-[9px]" />
                  </Link>
                </div>

                {/* Upload */}
                <div className="flex flex-col gap-3 p-4">
                  <div className="flex flex-col items-center justify-center gap-2 rounded-md border border-dashed border-[var(--outline-variant)] px-4 py-5">
                    <span className="text-sm font-medium text-foreground">Drop Files or</span>
                    <input id="rfWidgetReactFileInput" type="file" hidden accept="image/*" />
                    <Button size="toolbar" variant="secondary" className="gap-1">
                      <i className="fa-fw far fa-plus" />
                      <span>Select Files</span>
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
                      <div className="relative">
                        <i className="fa-fw far fa-link absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                        <input
                          className="input2 xsmall w-full rounded-md border border-[var(--outline-variant)] bg-card pl-9 pr-3 py-1.5 text-xs"
                          placeholder="Image or YouTube URL..."
                          type="text"
                        />
                      </div>
                    </div>
                  </form>
                </div>

                {/* Try with */}
                <div className="flex flex-col gap-2 border-t border-[var(--outline-variant)] p-4">
                  <p className="text-sm font-medium text-foreground">Try with:</p>
                  <Button variant="secondary" size="toolbar" className="w-full gap-1.5">
                    <i className="fa-fw far fa-webcam" />
                    My Webcam
                  </Button>
                  <Button variant="secondary" size="toolbar" className="w-full gap-1.5">
                    <i className="fa-fw far fa-code" />
                    My Machine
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
                    <canvas
                      className="absolute left-0 top-0"
                      style={{ width: "100%", height: "100%", objectFit: "contain" }}
                    />
                  </div>
                ) : (
                  <div className="absolute inset-0 grid place-items-center px-4 text-center">
                    <p className="text-lg font-medium text-muted-foreground">
                      Try this model on images, video, or use your webcam
                    </p>
                  </div>
                )}
                <div className="absolute bottom-4 right-4 font-mono text-sm text-white/60">
                  <span>0</span> objects detected
                </div>
              </div>

              {/* Right panel: visualizations */}
              <div className="flex w-full flex-col border-l border-[var(--outline-variant)] md:flex-none lg:w-48 xl:w-60">
                <div className="flex flex-col gap-3 border-b border-[var(--outline-variant)] p-4">
                  <p className="text-sm font-medium text-foreground">Model Visualizations</p>
                  <div className="flex flex-col gap-3">
                    <div className="text-xs">
                      <label className="flex justify-between text-secondary">
                        <span>Confidence Threshold:</span>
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
                      <label className="flex justify-between text-secondary">
                        <span>Opacity Threshold:</span>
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
                      <span className="text-xs font-medium text-foreground">Label Display:</span>
                      <select
                        className="w-full rounded-md border border-[var(--outline-variant)] bg-card px-3 py-2 text-xs text-foreground"
                        value={labelMode}
                        onChange={(e) => setLabelMode(e.target.value)}
                      >
                        <option value="predictions">Draw Confidence</option>
                        <option value="predictions-with-labels">Draw Labels</option>
                        <option value="boxes">Draw Boxes</option>
                        <option value="censor">Censor Predictions</option>
                      </select>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-foreground">
                      <input type="checkbox" id="showGroundTruth" />
                      <label htmlFor="showGroundTruth" className="font-medium">Show Ground Truth</label>
                    </div>
                  </div>
                </div>

                {/* JSON output */}
                <div className="flex h-[150px] w-full flex-1 flex-shrink flex-col gap-2 overflow-auto p-4">
                  <p className="text-sm font-medium text-foreground">Output</p>
                  <pre className="w-full rounded bg-[var(--surface-container-high)] p-3 font-mono text-[11px] text-secondary">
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
