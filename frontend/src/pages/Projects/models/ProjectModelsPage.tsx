import { useEffect, useMemo, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { listModels, presignModelDownload } from "@/api/models";
import { listJobs } from "@/api/jobs";
import type { ModelFileItem, JobItem } from "@/types/api";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ScrollAreaFill } from "@/components/ui/scroll-area";
import { PageContainer, PageHeader } from "@/components/ui/layout";
import { ProjectPageHeader } from "../shared/ProjectPageHeader";
import { useResolveProject } from "../shared/useResolveProject";

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "--";
  return new Date(iso).toLocaleDateString("zh-CN", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function ProjectModelsPage() {
  const { projectSlug } = useParams<{ projectSlug: string }>();
  const [search] = useSearchParams();
  const ws = search.get("workspace") ?? "";
  const { project, loading: projectLoading } = useResolveProject(projectSlug);

  const [models, setModels] = useState<ModelFileItem[]>([]);
  const [jobs, setJobs] = useState<JobItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState<string | null>(null);

  useEffect(() => {
    if (!projectSlug) return;
    let cancelled = false;
    void (async () => {
      try {
        const [allModels, allJobs] = await Promise.all([listModels(), listJobs()]);
        if (cancelled) return;
        const projectJobs = allJobs.filter((j) => j.name.includes(projectSlug!));
        const jobModelNames = new Set(projectJobs.map((j) => j.name));
        const projectModels = allModels.filter((m) => jobModelNames.has(m.filename) || jobModelNames.has(m.id));
        // Show all models if no project-specific models (for debugging)
        setModels(projectModels.length > 0 ? projectModels : allModels);
        // Debug: add mock data when no real models
        if (projectModels.length === 0 && allModels.length === 0) {
          setModels([
            { id: "mock-yolo26-001", filename: "yolo26n-trained.pt", size_bytes: 14_680_000, storage_key: "", created_at: new Date().toISOString() },
            { id: "mock-resnet-002", filename: "resnet50-finetuned.onnx", size_bytes: 97_000_000, storage_key: "", created_at: new Date(Date.now()-86400000).toISOString() },
            { id: "mock-unet-003", filename: "unet-segmentation.pt", size_bytes: 31_200_000, storage_key: "", created_at: new Date(Date.now()-172800000).toISOString() },
          ]);
          setJobs([
            { id: "mock-job-1", name: "yolo26n-trained.pt", status: "succeeded", mode: "local", updated_at: new Date().toISOString() } as JobItem,
            { id: "mock-job-2", name: "resnet50-finetuned.onnx", status: "succeeded", mode: "cloud", updated_at: new Date().toISOString() } as JobItem,
          ]);
        }
        setJobs(projectJobs);
      } catch { /* ignore */ } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [projectSlug]);

  async function handleDownload(modelId: string) {
    setDownloading(modelId);
    try {
      const { url } = await presignModelDownload(modelId);
      window.open(url, "_blank", "noopener,noreferrer");
    } catch { /* ignore */ } finally { setDownloading(null); }
  }

  if (projectLoading || !projectSlug) {
    return (
      <div className="flex h-full items-center justify-center p-8">
        <Skeleton className="h-64 w-full max-w-3xl" />
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <ProjectPageHeader icon="far fa-diagram-project" title="模型" />
      <ScrollAreaFill>
        <div className="flex flex-col gap-6 p-4 md:p-6">
          {loading ? (
            <div className="flex flex-col gap-4">
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-24 w-full" />
            </div>
          ) : models.length === 0 ? (
            <div className="rounded-[28px] border border-dashed border-white/[0.08] bg-[var(--surface-container)]/40 px-6 py-16 text-center">
              <div className="flex size-16 mx-auto items-center justify-center rounded-full bg-primary/10 text-primary/60">
                <i className="far fa-diagram-project text-2xl" />
              </div>
              <h3 className="mt-4 text-base font-semibold text-foreground">暂无模型</h3>
              <p className="mt-1 max-w-sm mx-auto text-sm text-muted-foreground">
                训练完成后，模型将显示在这里。前往训练页面开始训练。
              </p>
              <Button size="sm" className="mt-4 gap-1.5" asChild>
                <a href={`/projects/${projectSlug}/train?workspace=${ws}`}>
                  <i className="far fa-bolt" />前往训练
                </a>
              </Button>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {models.map((model) => {
                  const relatedJob = jobs.find((j) => j.name === model.filename || j.id === model.id);
                  return (
                    <div
                      key={model.id}
                      className="rounded-[28px] border border-white/[0.06] bg-[var(--surface-container)] p-5 shadow-none transition-colors hover:border-white/[0.12]"
                    >
                      <div className="flex items-start gap-3">
                        <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                          <i className="far fa-microchip text-lg" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <h3 className="truncate text-sm font-semibold text-foreground">{model.filename}</h3>
                          <p className="mt-0.5 text-xs text-muted-foreground font-mono">{model.id.slice(0, 12)}</p>
                        </div>
                      </div>

                      <div className="mt-4 flex flex-wrap gap-2 text-[11px] text-muted-foreground">
                        <span className="rounded-full bg-[var(--surface-container-high)] px-2 py-0.5">
                          {model.size_bytes ? formatBytes(model.size_bytes) : "未知大小"}
                        </span>
                        <span className="rounded-full bg-[var(--surface-container-high)] px-2 py-0.5">
                          {formatDate(model.created_at)}
                        </span>
                        {relatedJob && (
                          <span className={relatedJob.status === "succeeded"
                            ? "rounded-full bg-emerald-500/10 px-2 py-0.5 text-emerald-500"
                            : "rounded-full bg-amber-500/10 px-2 py-0.5 text-amber-500"
                          }>
                            {relatedJob.status === "succeeded" ? "训练完成" : relatedJob.status}
                          </span>
                        )}
                      </div>

                      <div className="mt-4 flex gap-2">
                        <Button
                          variant="default" size="xs" className="gap-1"
                          disabled={downloading === model.id}
                          onClick={() => void handleDownload(model.id)}
                        >
                          <i className="far fa-download text-[10px]" />
                          {downloading === model.id ? "下载中..." : "下载"}
                        </Button>
                        <Button variant="outline" size="xs" className="gap-1" asChild>
                          <a href={`/projects/${projectSlug}/test?workspace=${ws}&model=${model.id}`}>
                            <i className="far fa-flask text-[10px]" />
                            测试
                          </a>
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </ScrollAreaFill>
    </div>
  );
}
