import { useCallback, useEffect, useRef, useState } from "react";
import { Navigate, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { listProjects } from "@/api/projects";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/Skeleton";
import { cn } from "@/lib/utils";
import { notifyComingSoon } from "@/lib/uiFeedback";
import type { ProjectSummary } from "@/types/workspace";
import { ShellSecondarySidebar } from "@/components/shell/ShellSecondarySidebar";
import { ProjectSidebar } from "../shared/ProjectSidebar";
import {
  EmptyUploadDropzone,
  ProjectUploadFilesPanel,
} from "./ProjectUploadFilesPanel";
import { pe } from "../shared/projectM3Classes";
import type { ProjectTypeId } from "../shared/projectTypes";
import { addUploadBatch, getProjectDataset } from "../shared/projectDatasetStore";
import { UploadAllDuplicatesDialog } from "./UploadAllDuplicatesDialog";
import {
  buildUploadDuplicateCheckSet,
  canStartUpload,
  createUploadFileItem,
  filesFromInput,
  normalizeUploadFileName,
  partitionUploadFilesByDuplicate,
  revokeUploadFiles,
  type UploadFileItem,
  type UploadPhase,
} from "./uploadPageUtils";

type LocationState = {
  visibility?: "public" | "private";
  projectType?: ProjectTypeId;
};

function createDefaultBatchName(date = new Date()): string {
  const time = date.toLocaleString("zh-CN", {
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  return `于${time}创建`;
}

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

const PROCESS_MS = 900;

export function ProjectUploadPage() {
  const { t } = useTranslation("projects");
  const { projectSlug } = useParams<{ projectSlug: string }>();
  const [search] = useSearchParams();
  const location = useLocation();
  const state = (location.state as LocationState | null) ?? {};
  const workspaceSlug = search.get("workspace") ?? undefined;

  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const processTimersRef = useRef<number[]>([]);
  const uploadIntervalRef = useRef<number | null>(null);
  const uploadDoneToastRef = useRef(false);
  const pendingFilesRef = useRef<UploadFileItem[]>([]);
  const persistedPreviewUrlsRef = useRef<Set<string>>(new Set());
  const uploadHandledRef = useRef(false);
  const navigate = useNavigate();

  const [project, setProject] = useState<ProjectSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [batchName, setBatchName] = useState(createDefaultBatchName);
  const [tags, setTags] = useState("");
  const [instantBatch, setInstantBatch] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [pendingFiles, setPendingFiles] = useState<UploadFileItem[]>([]);
  const [uploadPhase, setUploadPhase] = useState<UploadPhase>("idle");
  const [allDuplicatesOpen, setAllDuplicatesOpen] = useState(false);

  const projectType = (state.projectType ?? project?.type ?? "object-detection") as ProjectTypeId;
  const visibility = state.visibility ?? project?.visibility ?? "private";

  function handleProjectMetaChange(patch: { name?: string; visibility?: "public" | "private" }) {
    setProject((current) => (current ? { ...current, ...patch } : current));
  }
  const hasFiles = pendingFiles.length > 0;

  useEffect(() => {
    if (!projectSlug || typeof localStorage === "undefined") return;
    // 清理旧版重复检测缓存（曾错误地在无图时仍保留文件名）
    localStorage.removeItem(`wave:upload-image-names:${projectSlug}`);
  }, [projectSlug]);

  useEffect(() => {
    pendingFilesRef.current = pendingFiles;
  }, [pendingFiles]);

  useEffect(() => {
    if (!projectSlug) return;
    let cancelled = false;
    void listProjects(workspaceSlug)
      .then((list) => {
        if (cancelled) return;
        setProject(list.find((p) => p.slug === projectSlug) ?? null);
      })
      .catch(() => {
        if (!cancelled) setProject(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [projectSlug, workspaceSlug]);

  useEffect(() => {
    const processTimers = processTimersRef;
    const uploadInterval = uploadIntervalRef;
    const pendingFilesSnapshot = pendingFilesRef;
    return () => {
      processTimers.current.forEach((id) => window.clearTimeout(id));
      if (uploadInterval.current !== null) {
        window.clearInterval(uploadInterval.current);
      }
      revokeUploadFiles(
        pendingFilesSnapshot.current.filter(
          (f) => !persistedPreviewUrlsRef.current.has(f.previewUrl),
        ),
      );
    };
  }, []);

  const markFileReady = useCallback((id: string) => {
    setPendingFiles((prev) =>
      prev.map((f) => (f.id === id ? { ...f, status: "ready" as const, progress: 0 } : f)),
    );
  }, []);

  const addFiles = useCallback(
    (list: FileList | File[] | null | undefined) => {
      const picked = filesFromInput(list);
      if (!picked.length) {
        toast.error(t("uploadPage.noImagesFound"));
        return;
      }
      if (!projectSlug) return;

      const pendingNames = pendingFilesRef.current.map((f) => f.file.name);
      const existingNames = buildUploadDuplicateCheckSet(
        getProjectDataset(projectSlug).images.map((img) => img.name),
        pendingNames,
      );
      const { unique, duplicates } = partitionUploadFilesByDuplicate(picked, existingNames);

      if (unique.length === 0) {
        setAllDuplicatesOpen(true);
        return;
      }

      if (duplicates.length > 0) {
        toast.info(t("uploadPage.partialDuplicatesSkipped", { count: duplicates.length }));
      }

      const items = unique.map(createUploadFileItem);
      setUploadPhase("idle");
      setPendingFiles((prev) => [...prev, ...items]);
      toast.success(t("uploadPage.filesAdded", { count: items.length }));

      for (const item of items) {
        const timerId = window.setTimeout(() => markFileReady(item.id), PROCESS_MS);
        processTimersRef.current.push(timerId);
      }
    },
    [markFileReady, projectSlug, t],
  );

  const removeFile = useCallback((id: string) => {
    setPendingFiles((prev) => {
      const target = prev.find((f) => f.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((f) => f.id !== id);
    });
  }, []);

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

  const finishUpload = useCallback(
    (completedFiles: UploadFileItem[]) => {
      if (uploadHandledRef.current || !projectSlug) return;
      if (completedFiles.length === 0 || !completedFiles.every((f) => f.status === "complete")) {
        return;
      }

      uploadHandledRef.current = true;
      if (uploadIntervalRef.current !== null) {
        window.clearInterval(uploadIntervalRef.current);
        uploadIntervalRef.current = null;
      }
      if (!uploadDoneToastRef.current) {
        uploadDoneToastRef.current = true;
        toast.success(t("uploadPage.uploadComplete"));
      }

      addUploadBatch(projectSlug, batchName, completedFiles);
      for (const file of completedFiles) {
        persistedPreviewUrlsRef.current.add(file.previewUrl);
      }

      setPendingFiles([]);
      setUploadPhase("idle");
      setBatchName(createDefaultBatchName());
      uploadDoneToastRef.current = false;

      const ws = workspaceSlug ? `?workspace=${encodeURIComponent(workspaceSlug)}` : "";
      void navigate(`/projects/${projectSlug}/annotate${ws}`, {
        state: { visibility, projectType },
      });
    },
    [projectSlug, batchName, workspaceSlug, navigate, visibility, projectType, t],
  );

  useEffect(() => {
    if (uploadPhase !== "uploading") return;

    const intervalId = window.setInterval(() => {
      setPendingFiles((prev) => {
        const next = prev.map((f) => {
          if (f.status !== "uploading") return f;
          const progress = Math.min(100, f.progress + 4 + Math.random() * 12);
          return {
            ...f,
            progress,
            status: progress >= 100 ? ("complete" as const) : ("uploading" as const),
          };
        });

        if (next.length > 0 && next.every((f) => f.status === "complete")) {
          queueMicrotask(() => finishUpload(next));
        }

        return next;
      });
    }, 120);

    uploadIntervalRef.current = intervalId;

    return () => {
      window.clearInterval(intervalId);
      uploadIntervalRef.current = null;
    };
  }, [uploadPhase, finishUpload]);

  const onSaveAndContinue = useCallback(() => {
    if (!canStartUpload(pendingFiles)) {
      toast.error(t("uploadPage.waitForProcessing"));
      return;
    }
    if (!projectSlug) return;

    const existingNames = buildUploadDuplicateCheckSet(
      getProjectDataset(projectSlug).images.map((img) => img.name),
      [],
    );
    const filesToUpload = pendingFiles.filter(
      (f) => !existingNames.has(normalizeUploadFileName(f.file.name)),
    );
    const skippedFiles = pendingFiles.filter((f) =>
      existingNames.has(normalizeUploadFileName(f.file.name)),
    );

    if (filesToUpload.length === 0) {
      revokeUploadFiles(pendingFiles);
      setPendingFiles([]);
      setAllDuplicatesOpen(true);
      return;
    }

    if (skippedFiles.length > 0) {
      revokeUploadFiles(skippedFiles);
      toast.info(t("uploadPage.partialDuplicatesSkipped", { count: skippedFiles.length }));
    }

    uploadDoneToastRef.current = false;
    uploadHandledRef.current = false;
    setUploadPhase("uploading");
    setPendingFiles(
      filesToUpload.map((f) =>
        f.status === "ready" || f.status === "complete"
          ? { ...f, status: "uploading" as const, progress: 0 }
          : f,
      ),
    );
  }, [pendingFiles, projectSlug, t]);

  if (!projectSlug) {
    return <Navigate to="/projects" replace />;
  }

  if (loading) {
    return (
      <div className="flex h-full min-h-0 items-center justify-center p-8">
        <Skeleton className="h-64 w-full max-w-3xl" />
      </div>
    );
  }

  if (!project) {
    return <Navigate to="/projects" replace />;
  }

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-background md:flex-row">
      <ShellSecondarySidebar>
        <ProjectSidebar
          projectName={project.name}
          projectId={project.id}
          projectType={projectType}
          visibility={visibility}
          active="upload"
          workspaceSlug={workspaceSlug}
          updatedAt={project.updated_at}
          onMetaChange={handleProjectMetaChange}
        />
      </ShellSecondarySidebar>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <header
            className={cn(
              "flex shrink-0 items-center gap-3 border-b px-4 py-4 md:px-6",
              pe.outline,
              "bg-card",
            )}
          >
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
                    onChange={(e) => setBatchName(e.target.value)}
                    className="rounded-[var(--radius-sm)] border-[var(--outline-variant)]"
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
                    className="rounded-[var(--radius-sm)] border-[var(--outline-variant)]"
                  />
                </div>
                <div className="flex items-center gap-2 pb-0.5">
                  <Checkbox
                    id="instant-batch"
                    checked={instantBatch}
                    onCheckedChange={(v) => setInstantBatch(v === true)}
                  />
                  <Label htmlFor="instant-batch" className="text-sm font-normal text-muted-foreground">
                    立即创建批次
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
                    dragOver={dragOver}
                    onDragEnter={onDragEnter}
                    onDragLeave={onDragLeave}
                    onDragOver={onDragOver}
                    onDrop={onDrop}
                    onSelectFiles={() => fileInputRef.current?.click()}
                    onSelectFolder={() => folderInputRef.current?.click()}
                    onRemoveFile={removeFile}
                    onSave={onSaveAndContinue}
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
                  "flex shrink-0 flex-col gap-4 overflow-y-auto border-t p-4 md:p-6 lg:w-[min(100%,320px)] lg:border-t-0 lg:border-l",
                  pe.outline,
                  pe.surfaceHigh,
                )}
              >
                <p className="text-base font-medium text-foreground">还没有数据？</p>
                <UploadAsideCard
                  icon="fa-mobile"
                  title="从手机上传"
                  description="扫描二维码，将手机中的图片与视频直接上传到本项目。"
                >
                  <div className="flex size-[90px] items-center justify-center rounded-[var(--radius-sm)] border border-dashed border-[var(--outline-variant)] bg-card">
                    <i className="far fa-qrcode text-3xl text-muted-foreground" aria-hidden />
                  </div>
                </UploadAsideCard>
                <UploadAsideCard
                  icon="fa-planet-ringed"
                  title="在 Universe 中搜索"
                  description="在全球最大的计算机视觉数据平台中搜索 60 万+ 数据集。"
                >
                  <div className="flex gap-2">
                    <Input
                      placeholder="搜索图片…"
                      className="rounded-[var(--radius-sm)] border-[var(--outline-variant)] bg-card"
                      onKeyDown={(e) => {
                        if (e.key === "Enter") notifyComingSoon("Universe 搜索");
                      }}
                    />
                    <Button
                      type="button"
                      variant="tonal"
                      size="icon-sm"
                      className="shrink-0 rounded-full"
                      aria-label="搜索"
                      onClick={() => notifyComingSoon("Universe 搜索")}
                    >
                      <i className="far fa-arrow-right" aria-hidden />
                    </Button>
                  </div>
                </UploadAsideCard>
                <UploadAsideCard
                  icon="fa-code"
                  title="批量上传"
                  description="使用 Python SDK、REST API 或 CLI 一次上传 1000+ 张图片。"
                >
                  <Button
                    type="button"
                    variant="outline"
                    className="w-fit gap-2 rounded-[var(--radius-full)]"
                    onClick={() => notifyComingSoon("批量上传文档")}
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
