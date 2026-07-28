import { useEffect, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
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
import { cn } from "@/lib/utils";

/* ── Metric gauge ── */

function MetricGauge({ label, value, color }: { label: string; value: number; color: string }) {
  const pct = value > 1 ? Math.min(100, value) : Math.min(100, value * 100);
  return (
    <div className="flex flex-col items-center gap-2 min-w-[80px]">
      <div className="relative size-12">
        <svg className="size-full -rotate-90" viewBox="0 0 48 48">
          <circle cx="24" cy="24" r="20" fill="none" stroke="var(--surface-container-highest)" strokeWidth="5" />
          <circle
            cx="24" cy="24" r="20" fill="none" stroke={color} strokeWidth="5"
            strokeDasharray={`${pct * 1.256} 125.6`} strokeLinecap="round"
          />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center font-mono text-[11px] font-semibold text-foreground">
          {pct.toFixed(0)}
        </span>
      </div>
      <span className="text-[11px] text-muted-foreground text-center leading-tight">{label}</span>
    </div>
  );
}

/* ── Page ── */

export function ProjectTestPage() {
  const { t } = useTranslation("projects");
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

  const [activeImageUrl, setActiveImageUrl] = useState<string>(() => testImages[0]?.url ?? "");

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
            allJobs = allJobs.concat(batch.filter((j) => !allJobs.some((e) => e.id === j.id)));
          }
          if (allJobs.length === 0) {
            const all = await listJobs();
            allJobs = all.filter((j) => j.status === "succeeded" && projectSlug && j.name.includes(projectSlug));
          }
        } else {
          allJobs = await listJobs();
          if (projectSlug) allJobs = allJobs.filter((j) => j.name.includes(projectSlug));
        }
        if (!cancelled) {
          const succeeded = allJobs.filter((j) => j.status === "succeeded");
          setTrainingJobs(succeeded);
          if (!selectedModelId && succeeded.length > 0 && succeeded[0]) setSelectedModelId(succeeded[0].id);
        }
      } catch { /* ignore */ } finally { if (!cancelled) setJobsLoaded(true); }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [versionsLoading, versions.length, projectSlug]);

  const selectedJob = useMemo(() => trainingJobs.find((j) => j.id === selectedModelId) ?? null, [trainingJobs, selectedModelId]);
  const metrics = useMemo(() => {
    const snap: Record<string, unknown> = selectedJob?.metrics_summary ?? {};
    return {
      mAP50: typeof snap.mAP50 === "number" ? snap.mAP50 : (typeof snap.map === "number" ? snap.map : 0),
      precision: typeof snap.precision === "number" ? snap.precision : 0,
      recall: typeof snap.recall === "number" ? snap.recall : 0,
    };
  }, [selectedJob?.metrics_summary]);

  const modelName = selectedJob?.name ?? `${projectSlug}-model`;
  const hasImage = Boolean(activeImageUrl);

  /* ── Loading ── */
  if (projectLoading || !projectSlug) {
    return (
      <div className="flex h-full items-center justify-center p-8">
        <Skeleton className="h-64 w-full max-w-3xl" />
      </div>
    );
  }

  /* ── Empty state ── */
  if (jobsLoaded && trainingJobs.length === 0) {
    return (
      <>
        <ProjectPageHeader icon="far fa-chart-bar" title={t("test.title")} />
        <ProjectEmptyState
          variant="hero"
          iconClassName="far fa-chart-bar"
          title={t("test.emptyTitle")}
          description={t("test.emptyDescription")}
          actions={
            <Button size="toolbar" className="gap-2" asChild>
              <Link to={`/projects/${projectSlug}/train?workspace=${ws}`}>
                <i className="far fa-bolt" aria-hidden />{t("test.goToTrain")}
              </Link>
            </Button>
          }
        />
      </>
    );
  }

  /* ── Main ── */
  return (
    <div className="flex h-full min-h-0 flex-col bg-[var(--surface-container-lowest)]">
      <ProjectPageHeader icon="far fa-chart-bar" title={t("test.title")} />

      <ScrollAreaFill>
        <div className="flex flex-col gap-6 p-4 md:p-6">

          {/* ── Model selector bar ── */}
          <div className="flex flex-wrap items-end gap-4">
            <div className="flex flex-col gap-1.5 min-w-0 flex-1">
              <label className="text-xs font-medium text-muted-foreground">{t("test.selectModel")}</label>
              <M3Select
                value={selectedModelId}
                onValueChange={setSelectedModelId}
                placeholder={jobsLoading ? t("test.loadingModels") : t("test.selectTrainedModel")}
                options={jobsLoading ? [] : trainingJobs.map((j) => ({ value: j.id, label: j.name }))}
              />
            </div>
            <div className="flex items-center gap-3 ml-auto">
              <div className="text-xs text-muted-foreground">
                <span className="font-medium text-foreground">{project?.name ?? projectSlug}</span>
                <span className="mx-2">·</span>
                <span>{t("test.imageCount", { count: dataset.serverImageTotal ?? dataset.images.length })}</span>
              </div>
            </div>
          </div>

          {/* ── Top header card: info + metrics ── */}
          <div className="rounded-[28px] bg-[var(--surface-container)] px-6 py-5">
            <div className="flex flex-col lg:flex-row lg:items-center gap-5">
              <div className="flex flex-col gap-1 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                  <span className="text-muted-foreground">{t("test.model")}</span>
                  <span className="font-medium text-foreground">{modelName}</span>
                  <span className="rounded-full bg-[var(--surface-container-high)] px-2.5 py-0.5 text-[11px] text-muted-foreground">
                    {selectedJob?.mode === "cloud" ? t("test.cloudTraining") : t("test.localTraining")}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                  <span className="text-muted-foreground">{t("test.type")}</span>
                  <span className="text-foreground">Roboflow RF-DETR Object Detection (Small)</span>
                </div>
              </div>

              <div className="flex flex-row flex-wrap items-center gap-6 px-4 py-3 rounded-2xl bg-[var(--surface-container-high)]">
                <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("test.metrics")}</span>
                <MetricGauge label={t("test.mAP50")} value={metrics.mAP50} color="var(--primary)" />
                <MetricGauge label={t("test.precision")} value={metrics.precision} color="#38bdf8" />
                <MetricGauge label={t("test.recall")} value={metrics.recall} color="#fbbf24" />
              </div>
            </div>
          </div>

          {/* ── Body: preview + side panel ── */}
          <div className="flex flex-1 min-h-0 flex-col lg:flex-row gap-4">

            {/* ── Left sidebar (compact) ── */}
            <div className="flex flex-row lg:flex-col gap-3 lg:w-48 xl:w-56 shrink-0 order-2 lg:order-1">
              {/* Sample images */}
              {testImages.length > 0 && (
                <div className="flex lg:flex-col gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground hidden lg:block">{t("test.testSamples")}</span>
                  {testImages.map((img) => (
                    <button
                      key={img.id}
                      type="button"
                      className={cn(
                        "relative aspect-[4/3] w-16 lg:w-full overflow-hidden rounded-xl",
                        "ring-2 ring-transparent transition-all duration-200",
                        activeImageUrl === img.url ? "ring-primary" : "hover:ring-[var(--outline-variant)]",
                      )}
                      onClick={() => setActiveImageUrl(img.url)}
                    >
                      {img.url ? (
                        <img src={img.url} alt="" className="size-full object-cover" />
                      ) : (
                        <div className="flex size-full items-center justify-center bg-[var(--surface-container-high)] text-muted-foreground">
                          <i className="far fa-image text-lg" />
                        </div>
                      )}
                    </button>
                  ))}
                </div>
              )}

              {/* Quick actions */}
              <div className="flex flex-row lg:flex-col gap-2">
                <Button variant="outline" size="sm" className="gap-1.5 w-full justify-start"
                  onClick={() => toast.info(t("test.webcamWIP"))}>
                  <i className="far fa-webcam text-sm" />{t("test.webcam")}
                </Button>
                <Button variant="outline" size="sm" className="gap-1.5 w-full justify-start"
                  onClick={() => toast.info(t("test.localDeviceWIP"))}>
                  <i className="far fa-code text-sm" />{t("test.localDevice")}
                </Button>
              </div>

              <Link
                to={`/projects/${projectSlug}/dataset?workspace=${ws}`}
                className="text-[11px] text-primary hover:underline mt-auto hidden lg:block"
              >
                {t("test.viewTestSet")}
              </Link>
            </div>

            {/* ── Center preview ── */}
            <div className="flex-1 min-h-[400px] lg:min-h-[500px] order-1 lg:order-2">
              <div className={cn(
                "relative size-full min-h-[400px] lg:min-h-[500px] rounded-[28px] overflow-hidden",
                hasImage ? "bg-black" : "bg-[var(--surface-container)]",
              )}>
                {hasImage ? (
                  <img
                    src={activeImageUrl}
                    alt={t("test.title")}
                    className="absolute inset-0 size-full object-contain"
                  />
                ) : (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 p-8 text-center">
                    <div className="flex size-16 items-center justify-center rounded-full bg-[var(--surface-container-high)] text-muted-foreground">
                      <i className="far fa-image text-2xl" />
                    </div>
                    <div>
                      <h3 className="text-base font-semibold text-foreground">{t("test.readyToTest")}</h3>
                      <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                        {t("test.readyToTestHint")}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2 justify-center">
                      <Button variant="default" size="sm" className="gap-1.5">
                        <i className="far fa-upload text-sm" />{t("test.chooseFile")}
                      </Button>
                      <form onSubmit={(e) => { e.preventDefault(); const inp = e.currentTarget.querySelector("input"); if (inp?.value) setActiveImageUrl(inp.value); }}>
                        <div className="flex gap-2">
                          <Input placeholder={t("test.pasteImageUrl")} className="h-9 w-48 text-xs" />
                          <Button type="submit" variant="outline" size="sm">{t("test.load")}</Button>
                        </div>
                      </form>
                    </div>
                  </div>
                )}

                {hasImage && (
                  <div className="absolute bottom-4 right-4 rounded-full bg-black/60 px-3 py-1 font-mono text-xs text-white/80">
                    {t("test.objectCount", { count: 0 })}
                  </div>
                )}
              </div>
            </div>

            {/* ── Right panel ── */}
            <div className="flex flex-col gap-5 lg:w-56 xl:w-64 shrink-0 order-3">
              <div className="rounded-[28px] bg-[var(--surface-container)] p-5">
                <h3 className="text-sm font-semibold text-foreground mb-4">{t("test.visualizationParams")}</h3>

                <div className="flex flex-col gap-4">
                  {/* Confidence slider */}
                  <div>
                    <label className="flex justify-between text-xs mb-1.5">
                      <span className="text-muted-foreground">{t("test.confidenceThreshold")}</span>
                      <span className="font-mono font-medium text-foreground">{confidence}%</span>
                    </label>
                    <input
                      type="range" className="w-full accent-primary" min={1} max={99}
                      value={confidence} onChange={(e) => setConfidence(Number(e.target.value))}
                    />
                  </div>

                  {/* Opacity slider */}
                  <div>
                    <label className="flex justify-between text-xs mb-1.5">
                      <span className="text-muted-foreground">{t("test.opacity")}</span>
                      <span className="font-mono font-medium text-foreground">{opacity}%</span>
                    </label>
                    <input type="range" className="w-full accent-primary" min={1} max={99}
                      value={opacity} onChange={(e) => setOpacity(Number(e.target.value))}
                    />
                  </div>

                  {/* Label display */}
                  <div>
                    <label className="text-xs text-muted-foreground mb-1.5 block">{t("test.labelDisplay")}</label>
                    <M3Select
                      value={labelMode}
                      onValueChange={setLabelMode}
                      options={[
                        { value: "predictions", label: t("test.showConfidence") },
                        { value: "predictions-with-labels", label: t("test.showLabels") },
                        { value: "boxes", label: t("test.boxesOnly") },
                        { value: "censor", label: t("test.hideDetections") },
                      ]}
                    />
                  </div>

                  {/* Show ground truth */}
                  <label className="flex items-center gap-2 cursor-pointer">
                    <Checkbox id="showGroundTruth" />
                    <span className="text-xs text-foreground">{t("test.showGroundTruth")}</span>
                  </label>
                </div>
              </div>

              {/* JSON output */}
              <div className="rounded-[28px] border border-white/[0.06] bg-[var(--surface-container)] p-5 flex-1 flex flex-col min-h-[120px]">
                <h3 className="text-sm font-semibold text-foreground mb-3">{t("test.output")}</h3>
                <ScrollAreaFill className="flex-1 min-h-0 rounded-xl bg-[var(--surface-container-high)] overflow-auto">
                  <pre className="text-[11px] font-mono text-foreground whitespace-pre-wrap break-all p-3">{`{
  "predictions": [],
  "image": { "width": 525, "height": 700 },
  "model": "${modelName}"
}`}</pre>
                </ScrollAreaFill>
              </div>
            </div>
          </div>

        </div>
      </ScrollAreaFill>
    </div>
  );
}
