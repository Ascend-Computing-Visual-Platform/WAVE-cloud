import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { listJobs } from "@/api/jobs";
import { apiErrorMessage } from "@/api/client";
import { listModels, presignModelDownload } from "@/api/models";
import { Button } from "@/components/ui/button";
import { emptyStateClass, iconFrameClass } from "@/lib/m3Classes";
import { ScrollAreaFill } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { OpenSourceModelsSection } from "@/pages/Models/OpenSourceModelsSection";
import type {
  ModelTask,
  OpenSourceModel,
} from "@/pages/Models/openSourceCatalog";
import { marketModelCheckpoint } from "@/pages/Models/openSourceCatalog";
import type { JobItem, ModelFileItem } from "@/types/api";
import { ProjectPageHeader } from "../shared/ProjectPageHeader";
import { useResolveProject } from "../shared/useResolveProject";

const TASK_TO_SPEC: Record<ModelTask, string> = {
  Classification: "classify",
  "Object Detection": "detect",
  "Object Tracking": "track",
  "Semantic Segmentation": "segment",
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "--";
  return new Date(iso).toLocaleDateString("zh-CN", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function outputModelId(job: JobItem): string | null {
  const snapshot = job.metrics_summary ?? {};
  const direct = snapshot.output_model_id;
  if (typeof direct === "string") return direct;
  const finalMetrics = snapshot.final_metrics;
  if (finalMetrics && typeof finalMetrics === "object") {
    const nested = (finalMetrics as Record<string, unknown>).output_model_id;
    if (typeof nested === "string") return nested;
  }
  return null;
}

export function ProjectModelsPage() {
  const { t } = useTranslation("projects");
  const navigate = useNavigate();
  const { projectSlug } = useParams<{ projectSlug: string }>();
  const [search] = useSearchParams();
  const {
    project,
    loading: projectLoading,
    workspaceSlug,
  } = useResolveProject(projectSlug);
  const ws = search.get("workspace") || workspaceSlug || "";
  const [models, setModels] = useState<ModelFileItem[]>([]);
  const [jobs, setJobs] = useState<JobItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState<string | null>(null);

  useEffect(() => {
    if (!project) return;
    let cancelled = false;
    void Promise.all([
      listModels(Number(project.id)),
      listJobs({ project_id: Number(project.id) }),
    ])
      .then(([projectModels, projectJobs]) => {
        if (cancelled) return;
        setModels(projectModels);
        setJobs(projectJobs);
      })
      .catch((error) => toast.error(apiErrorMessage(error, "加载模型失败")))
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [project]);

  const jobByModelId = useMemo(
    () => new Map(jobs.map((job) => [outputModelId(job), job])),
    [jobs],
  );

  async function handleDownload(modelId: string) {
    setDownloading(modelId);
    try {
      const { url } = await presignModelDownload(modelId);
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (error) {
      toast.error(apiErrorMessage(error, "下载失败"));
    } finally {
      setDownloading(null);
    }
  }

  function useMarketModel(model: OpenSourceModel, variant: string) {
    if (!projectSlug) return;
    const params = new URLSearchParams({
      source: "market",
      model: model.id,
      task: TASK_TO_SPEC[model.task],
    });
    if (ws) params.set("workspace", ws);
    if (variant) params.set("variant", variant);
    const checkpoint = marketModelCheckpoint(model, variant);
    if (checkpoint) params.set("checkpoint", checkpoint);
    void navigate(`/projects/${projectSlug}/train?${params.toString()}`);
  }

  if (projectLoading || !projectSlug) {
    return (
      <div className="flex h-full items-center justify-center p-8">
        <Skeleton className="h-64 w-full max-w-4xl" />
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <ProjectPageHeader icon="far fa-diagram-project" title={t("models.title")} />
      <ScrollAreaFill>
        <div className="flex flex-col gap-10 p-4 md:p-6">
          <section className="space-y-5">
            <div>
              <h2 className="text-lg font-medium">训练产物</h2>
              <p className="text-sm text-muted-foreground">
                已完成训练并导出的模型可以直接测试或部署。
              </p>
            </div>
            {loading ? (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                <Skeleton className="h-44" />
                <Skeleton className="h-44" />
              </div>
            ) : models.length === 0 ? (
              <div className={emptyStateClass}>
                <span className={iconFrameClass("accent", "lg")}>
                  <i className="far fa-cubes text-xl text-primary/60" aria-hidden />
                </span>
                <p className="text-sm text-muted-foreground">当前项目还没有训练产物。</p>
                <Button
                  className="mt-2"
                  size="sm"
                  onClick={() =>
                    void navigate(
                      `/projects/${projectSlug}/train${ws ? `?workspace=${encodeURIComponent(ws)}` : ""}`,
                    )
                  }
                >
                  <i className="far fa-bolt" />
                  前往训练
                </Button>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {models.map((model) => {
                  const relatedJob = jobByModelId.get(model.id);
                  const deployable = model.filename.toLowerCase().endsWith(".onnx");
                  return (
                    <article
                      key={model.id}
                      className="rounded-xl border border-[var(--outline-variant)] bg-[var(--surface-container)] p-5"
                    >
                      <div className="flex items-start gap-3">
                        <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                          <i className="far fa-microchip text-lg" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <h3 className="truncate text-sm font-semibold">{model.filename}</h3>
                          <p className="mt-0.5 font-mono text-xs text-muted-foreground">
                            {model.id.slice(0, 12)}
                          </p>
                        </div>
                      </div>
                      <div className="mt-4 flex flex-wrap gap-2 text-[11px] text-muted-foreground">
                        <span className="rounded-full bg-[var(--surface-container-high)] px-2 py-0.5">
                          {formatBytes(model.size_bytes)}
                        </span>
                        <span className="rounded-full bg-[var(--surface-container-high)] px-2 py-0.5">
                          {formatDate(model.created_at)}
                        </span>
                        {relatedJob ? (
                          <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-emerald-500">
                            训练完成
                          </span>
                        ) : null}
                      </div>
                      <div className="mt-4 flex flex-wrap gap-2">
                        <Button
                          size="xs"
                          disabled={downloading === model.id}
                          onClick={() => void handleDownload(model.id)}
                        >
                          <i className="far fa-download text-[10px]" />
                          {downloading === model.id ? "下载中" : "下载"}
                        </Button>
                        <Button variant="outline" size="xs" asChild>
                          <a
                            href={`/projects/${projectSlug}/test?workspace=${ws}&model=${model.id}${relatedJob ? `&job=${relatedJob.id}` : ""}`}
                          >
                            <i className="far fa-flask text-[10px]" />
                            测试
                          </a>
                        </Button>
                        {deployable ? (
                          <Button variant="outline" size="xs" asChild>
                            <a href={`/projects/${projectSlug}/deploy?workspace=${ws}&model=${model.id}`}>
                              <i className="far fa-rocket text-[10px]" />
                              部署
                            </a>
                          </Button>
                        ) : null}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          <OpenSourceModelsSection onUseModel={useMarketModel} />
        </div>
      </ScrollAreaFill>
    </div>
  );
}
