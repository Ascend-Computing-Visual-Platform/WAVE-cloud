import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Navigate, useLocation, useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  buildProjectSegmentHref,
  buildProjectsListHref,
} from "../shared/projectRouteQuery";
import { useResolveProject } from "../shared/useResolveProject";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type { ProjectSummary } from "@/types/workspace";
import { ProjectSidebar } from "../shared/ProjectSidebar";
import {
  EmptyUploadDropzone,
  ProjectUploadFilesPanel,
} from "./ProjectUploadFilesPanel";
import { pe } from "../shared/projectM3Classes";
import type { ProjectTypeId } from "../shared/projectTypes";
import { UploadAllDuplicatesDialog } from "./UploadAllDuplicatesDialog";
import {
  addUploadFiles,
  removeUploadFile,
  setUploadBatchName,
  setUploadNavigateAfterComplete,
  setUploadPageActive,
  setUploadProjectContext,
  startProjectUpload,
} from "./projectUploadStore";
import { useProjectUpload } from "./useProjectUpload";
import { canStartUpload } from "./uploadPageUtils";

type LocationState = {
  visibility?: "public" | "private";
  projectType?: ProjectTypeId;
};

function UploadAsideCard({
  icon,
  title,
  description,
  children,
}: {
  icon: string;
  title: string;
  description: string;
  children?: React.ReactNode;
}) {
  return (
    <div className={cn(pe.card, "flex flex-col gap-3 p-4")}>
      <div className="flex size-10 items-center justify-center rounded-full bg-[var(--surface-container-high)] text-primary">
        <i className={cn("far", icon)} aria-hidden />
      </div>
      <div className="flex flex-col gap-1">
        <h3 className="text-sm font-medium text-foreground">{title}</h3>
        <p className={pe.body}>{description}</p>
      </div>
      {children}
    </div>
  );
}

export function ProjectUploadPage() {
  const { t } = useTranslation("projects");
  const { projectSlug } = useParams<{ projectSlug: string }>();
  const location = useLocation();
  const state = (location.state as LocationState | null) ?? {};
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();

  const { project, loading, routeQuery, workspaceSlug } = useResolveProject(projectSlug);
  const { pendingFiles, importingCount, uploadPhase, batchName } = useProjectUpload(projectSlug);

  const [tags, setTags] = useState("");
  const [instantBatch, setInstantBatch] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [allDuplicatesOpen, setAllDuplicatesOpen] = useState(false);
  const lastAutoSavedFingerprintRef = useRef<string | null>(null);

  const projectType = (state.projectType ?? project?.type ?? "object-detection") as ProjectTypeId;
  const visibility = state.visibility ?? project?.visibility ?? "private";

  const [metaPatch, setMetaPatch] = useState<Partial<ProjectSummary>>({});
  const resolvedProject = useMemo(
    () => (project ? { ...project, ...metaPatch } : null),
    [project, metaPatch],
  );

  function handleProjectMetaChange(patch: { name?: string; visibility?: "public" | "private" }) {
    setMetaPatch((prev) => ({ ...prev, ...patch }));
  }

  const hasFiles = pendingFiles.length > 0 || importingCount > 0 || uploadPhase === "uploading";

  useEffect(() => {
    if (!projectSlug || typeof localStorage === "undefined") return;
    localStorage.removeItem(`wave:upload-image-names:${projectSlug}`);
  }, [projectSlug]);

  useEffect(() => {
    if (!projectSlug) return;

    setUploadPageActive(projectSlug, true);
    setUploadNavigateAfterComplete(projectSlug, () => {
      void navigate(buildProjectSegmentHref(projectSlug, "annotate", routeQuery), {
        state: { visibility, projectType },
      });
    });

    return () => {
      setUploadPageActive(projectSlug, false);
      setUploadNavigateAfterComplete(projectSlug, undefined);
    };
  }, [projectSlug, navigate, routeQuery, visibility, projectType]);

  useEffect(() => {
    if (!projectSlug || !resolvedProject) {
      if (projectSlug) setUploadProjectContext(projectSlug, null);
      return;
    }
    setUploadProjectContext(projectSlug, {
      projectId: resolvedProject.id,
      projectName: resolvedProject.name,
    });
    return () => {
      setUploadProjectContext(projectSlug, null);
    };
  }, [projectSlug, resolvedProject]);

  const addFiles = useCallback(
    (list: FileList | File[] | null | undefined) => {
      if (!projectSlug) return;
      void addUploadFiles(projectSlug, list).then((result) => {
        if (result.ok === false) {
          if (result.reason === "no_images") {
            toast.error(t("uploadPage.noImagesFound"));
          } else {
            setAllDuplicatesOpen(true);
          }
        }
      });
    },
    [projectSlug, t],
  );

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragOver(false);
      addFiles(e.dataTransfer.files);
    },
    [addFiles],
  );

  const onDragEnter = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(true);
  }, []);

  const onDragLeave = useCallback(() => setDragOver(false), []);

  const onDragOver = useCallback((e: React.DragEvent) => e.preventDefault(), []);

  const tryStartUpload = useCallback(() => {
    if (!projectSlug) return;
    const result = startProjectUpload(projectSlug);
    if (result === "not_ready") {
      toast.error(t("uploadPage.waitForProcessing"));
      return;
    }
    if (result === "all_duplicates") {
      setAllDuplicatesOpen(true);
    }
  }, [projectSlug, t]);

  const readyToAutoSave = useMemo(() => {
    if (importingCount > 0 || uploadPhase === "uploading") return null;
    if (!canStartUpload(pendingFiles) || pendingFiles.length === 0) return null;
    return pendingFiles.map((f) => f.id).join(",");
  }, [pendingFiles, importingCount, uploadPhase]);

  useEffect(() => {
    if (!instantBatch) {
      lastAutoSavedFingerprintRef.current = null;
      return;
    }
    if (!projectSlug || !readyToAutoSave) return;
    if (lastAutoSavedFingerprintRef.current === readyToAutoSave) return;

    lastAutoSavedFingerprintRef.current = readyToAutoSave;
    tryStartUpload();
  }, [instantBatch, projectSlug, readyToAutoSave, tryStartUpload]);

  if (!projectSlug) {
    return <Navigate to={buildProjectsListHref(routeQuery)} replace />;
  }

  if (loading) {
    return (
      <div className="flex h-full min-h-0 items-center justify-center p-8">
        <Skeleton className="h-64 w-full max-w-3xl" />
      </div>
    );
  }

  if (!resolvedProject) {
    return <Navigate to={buildProjectsListHref(routeQuery)} replace />;
  }

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-background md:flex-row">
      <ProjectSidebar
        projectName={resolvedProject.name}
        projectId={resolvedProject.id}
        projectType={projectType}
        visibility={visibility}
        active="upload"
        workspaceSlug={workspaceSlug}
        folderGroupSlug={routeQuery.group}
        updatedAt={resolvedProject.updated_at}
        onMetaChange={handleProjectMetaChange}
      />

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className={pe.pageHeader}>
          <div className="flex size-10 items-center justify-center rounded-full bg-[var(--surface-container-high)] text-primary">
            <i className="far fa-upload" aria-hidden />
          </div>
          <h1 className={pe.titleMd}>上传</h1>
        </header>

        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden p-4 md:p-6">
            <div className="mb-4 flex shrink-0 flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-end">
              <div className="flex min-w-[200px] flex-1 flex-col gap-1.5">
                <Label htmlFor="batch-name" className={pe.label}>
                  批次名称
                </Label>
                <Input
                  id="batch-name"
                  value={batchName}
                  onChange={(e) => setUploadBatchName(projectSlug, e.target.value)}
                  variant="outlined"
                  disabled={uploadPhase === "uploading"}
                />
              </div>
              <div className="flex min-w-[200px] flex-1 flex-col gap-1.5">
                <Label htmlFor="upload-tags" className={pe.label}>
                  标签
                </Label>
                <Input
                  id="upload-tags"
                  value={tags}
                  placeholder="搜索或添加图片标签…"
                  onChange={(e) => setTags(e.target.value)}
                  variant="outlined"
                />
              </div>
              <div className="flex items-center gap-2 pb-0.5">
                <Checkbox
                  id="instant-batch"
                  checked={instantBatch}
                  disabled={uploadPhase === "uploading"}
                  onCheckedChange={(v) => setInstantBatch(v === true)}
                />
                <Label htmlFor="instant-batch" className="text-sm font-normal text-muted-foreground">
                  {t("uploadPage.instantBatch")}
                </Label>
              </div>
            </div>

            {hasFiles ? (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept="image/*,.jpg,.jpeg,.png,.bmp,.webp,.avif,.gif"
                  className="hidden"
                  onChange={(e) => {
                    addFiles(e.target.files);
                    e.target.value = "";
                  }}
                />
                <input
                  ref={folderInputRef}
                  type="file"
                  multiple
                  className="hidden"
                  {...({ webkitdirectory: "", directory: "" } as React.InputHTMLAttributes<HTMLInputElement>)}
                  onChange={(e) => {
                    addFiles(e.target.files);
                    e.target.value = "";
                  }}
                />
                <ProjectUploadFilesPanel
                  files={pendingFiles}
                  uploadPhase={uploadPhase}
                  importingCount={importingCount}
                  dragOver={dragOver}
                  onDragEnter={onDragEnter}
                  onDragLeave={onDragLeave}
                  onDragOver={onDragOver}
                  onDrop={onDrop}
                  onSelectFiles={() => fileInputRef.current?.click()}
                  onSelectFolder={() => folderInputRef.current?.click()}
                  onRemoveFile={(id) => removeUploadFile(projectSlug, id)}
                  onSave={tryStartUpload}
                />
              </>
            ) : (
              <EmptyUploadDropzone
                dragOver={dragOver}
                fileInputRef={fileInputRef}
                folderInputRef={folderInputRef}
                onDragEnter={onDragEnter}
                onDragLeave={onDragLeave}
                onDragOver={onDragOver}
                onDrop={onDrop}
                onFilesChange={addFiles}
                onFolderChange={addFiles}
                onSelectFiles={() => fileInputRef.current?.click()}
                onSelectFolder={() => folderInputRef.current?.click()}
              />
            )}
          </div>

          {!hasFiles ? (
            <aside
              className={cn(
                "flex w-full shrink-0 flex-col gap-4 overflow-y-auto border-t p-4 md:p-6 lg:w-[min(100%,320px)] lg:border-t-0 lg:border-l",
                pe.outline,
                pe.surfaceHigh,
              )}
            >
              <p className="text-base font-medium text-foreground">还没有数据？</p>
              <UploadAsideCard
                icon="fa-mobile"
                title={t("tips.uploadFromPhone")}
                description="扫描二维码，将手机中的图片与视频直接上传到本项目。"
              >
                <div className="flex size-[90px] items-center justify-center rounded-[var(--radius-sm)] border border-dashed border-[var(--outline-variant)] bg-card">
                  <i className="far fa-qrcode text-3xl text-muted-foreground" aria-hidden />
                </div>
              </UploadAsideCard>
              <UploadAsideCard
                icon="fa-planet-ringed"
                title={t("tips.searchInUniverse")}
                description="在全球最大的计算机视觉数据平台中搜索 60 万+ 数据集。"
              >
                <div className="flex gap-2">
                  <Input
                    placeholder="搜索图片…"
                    variant="outlined"
                    className="bg-card"
                    onKeyDown={(e) => {
                      if (e.key === "Enter") toast.info("Universe 搜索 - 功能开发中");
                    }}
                  />
                  <Button
                    type="button"
                    variant="tonal"
                    size="icon-sm"
                    className="shrink-0 rounded-full"
                    aria-label="搜索"
                    onClick={() => toast.info("Universe 搜索 - 功能开发中")}
                  >
                    <i className="far fa-arrow-right" aria-hidden />
                  </Button>
                </div>
              </UploadAsideCard>
              <UploadAsideCard
                icon="fa-code"
                title={t("tips.batchUpload")}
                description="使用 Python SDK、REST API 或 CLI 一次上传 1000+ 张图片。"
              >
                <Button
                  type="button"
                  variant="outline"
                  className="w-fit gap-2 rounded-[var(--radius-full)]"
                  onClick={() => toast.info("批量上传文档 - 功能开发中")}
                >
                  <i className="far fa-code text-xs" aria-hidden />
                  了解更多
                </Button>
              </UploadAsideCard>
            </aside>
          ) : null}
        </div>
      </div>

      <UploadAllDuplicatesDialog open={allDuplicatesOpen} onOpenChange={setAllDuplicatesOpen} />
    </div>
  );
}
