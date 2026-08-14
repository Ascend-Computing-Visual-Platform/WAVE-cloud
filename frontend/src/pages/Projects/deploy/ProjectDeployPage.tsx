import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { Rocket } from "lucide-react";

import {
  listDeploymentServices,
  type DeploymentCredential,
  type DeploymentService,
} from "@/api/deploy";
import { apiErrorMessage } from "@/api/client";
import { listModels } from "@/api/models";
import { Button } from "@/components/ui/button";
import { ScrollAreaFill } from "@/components/ui/scroll-area";
import { emptyStateClass } from "@/lib/m3Classes";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import type { ModelFileItem } from "@/types/api";
import {
  DeploymentCredentialsDialog,
  PublishDeploymentDialog,
} from "@/pages/Models/DeploymentDialogs";
import { DeploymentServicesPanel } from "@/pages/Models/DeploymentServicesPanel";
import { DeployCloudPanel } from "@/pages/Models/DeployCloudPanel";
import { useResolveProject } from "../shared/useResolveProject";
import { ProjectPageHeader } from "../shared/ProjectPageHeader";

export function ProjectDeployPage() {
  const { projectSlug } = useParams<{ projectSlug: string }>();
  const [search] = useSearchParams();
  const requestedModelId = search.get("model");
  const { project, loading: projectLoading } = useResolveProject(projectSlug);
  const [models, setModels] = useState<ModelFileItem[]>([]);
  const [services, setServices] = useState<DeploymentService[]>([]);
  const [loading, setLoading] = useState(true);
  const [publishTarget, setPublishTarget] = useState<ModelFileItem | null>(null);
  const [credential, setCredential] = useState<DeploymentCredential | null>(null);
  const requestedModelOpenedRef = useRef(false);

  const refresh = useCallback(async () => {
    if (!project) return;
    setLoading(true);
    try {
      const [projectModels, allServices] = await Promise.all([
        listModels(Number(project.id)),
        listDeploymentServices(),
      ]);
      const modelIds = new Set(projectModels.map((item) => item.id));
      const projectServices = allServices.filter((item) => modelIds.has(item.model_id));
      setModels(projectModels);
      setServices(projectServices);
      if (requestedModelId && !requestedModelOpenedRef.current) {
        const requested = projectModels.find((model) => model.id === requestedModelId);
        const alreadyPublished = projectServices.some(
          (service) => service.model_id === requestedModelId,
        );
        if (requested && !alreadyPublished) {
          requestedModelOpenedRef.current = true;
          setPublishTarget(requested);
        }
      }
    } catch (error) {
      toast.error(apiErrorMessage(error, "加载部署信息失败"));
    } finally {
      setLoading(false);
    }
  }, [project, requestedModelId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 首次进入页面后加载远端资源
    void refresh();
  }, [refresh]);

  const deployableModels = useMemo(
    () => models.filter((model) => model.filename.toLowerCase().endsWith(".onnx")),
    [models],
  );

  if (projectLoading || !projectSlug) {
    return (
      <div className="flex h-full items-center justify-center p-8">
        <Skeleton className="h-64 w-full max-w-4xl" />
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <ProjectPageHeader icon="far fa-rocket" title="部署" />
      <ScrollAreaFill>
        <div className="flex flex-col gap-8 p-4 md:p-6">
          <section className="grid gap-4">
            <div>
              <h2 className="text-base font-medium">选择可部署模型</h2>
              <p className="text-sm text-muted-foreground">
                发布 ONNX 模型后会生成独立调用地址和一次性 API Key。
              </p>
            </div>
            {loading ? (
              <Skeleton className="h-28 w-full" />
            ) : deployableModels.length === 0 ? (
              <div className={emptyStateClass}>
                <p className="text-sm text-muted-foreground">
                  还没有可部署的 ONNX 训练产物。请先完成训练和模型导出。
                </p>
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {deployableModels.map((model) => (
                  <div
                    key={model.id}
                    className="rounded-xl border border-[var(--outline-variant)] bg-[var(--surface-container)] p-4"
                  >
                    <p className="truncate text-sm font-medium">{model.filename}</p>
                    <p className="mt-1 font-mono text-xs text-muted-foreground">
                      {(model.size_bytes / 1024 / 1024).toFixed(2)} MB
                    </p>
                    <Button className="mt-4" size="sm" onClick={() => setPublishTarget(model)}>
                      <Rocket className="size-4" />
                      发布在线服务
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </section>

          <DeploymentServicesPanel
            services={services}
            loading={loading}
            onRefresh={refresh}
            onCredential={setCredential}
          />

          <section className="mt-6">
            <DeployCloudPanel />
          </section>
        </div>
      </ScrollAreaFill>

      <PublishDeploymentDialog
        key={publishTarget?.id ?? "closed"}
        model={publishTarget}
        onOpenChange={(open) => {
          if (!open) setPublishTarget(null);
        }}
        onCreated={(created) => {
          setCredential(created);
          void refresh();
        }}
      />
      <DeploymentCredentialsDialog
        credential={credential}
        onOpenChange={(open) => {
          if (!open) setCredential(null);
        }}
      />
    </div>
  );
}
