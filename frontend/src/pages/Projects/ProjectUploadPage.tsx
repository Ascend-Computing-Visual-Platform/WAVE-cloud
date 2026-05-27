import { useCallback, useEffect, useRef, useState } from "react";
import { Navigate, useLocation, useParams, useSearchParams } from "react-router-dom";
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
import { ProjectSidebar } from "./ProjectSidebar";
import { pe } from "./projectM3Classes";
import type { ProjectTypeId } from "./projectTypes";

type LocationState = {
  visibility?: "public" | "private";
  projectType?: ProjectTypeId;
};

const SUPPORTED_FORMATS = [
  { icon: "fa-images", title: "图像", ext: ".jpg, .png, .bmp, .webp, .avif" },
  { icon: "fa-draw-square", title: "标注", ext: "26 种格式" },
  { icon: "fa-video", title: "视频", ext: ".mov, .mp4" },
  { icon: "fa-file-pdf", title: "PDF", ext: ".pdf" },
] as const;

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
  const { projectSlug } = useParams<{ projectSlug: string }>();
  const [search] = useSearchParams();
  const location = useLocation();
  const state = (location.state as LocationState | null) ?? {};
  const workspaceSlug = search.get("workspace") ?? undefined;

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [project, setProject] = useState<ProjectSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [batchName, setBatchName] = useState("default");
  const [tags, setTags] = useState("");
  const [instantBatch, setInstantBatch] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  const projectType = (state.projectType ?? project?.type ?? "object-detection") as ProjectTypeId;
  const visibility = state.visibility ?? "public";

  useEffect(() => {
    if (!projectSlug) return;
    let cancelled = false;
    void listProjects(workspaceSlug)
      .then((list) => {
        if (cancelled) return;
        const found = list.find((p) => p.slug === projectSlug);
        setProject(found ?? null);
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

  const onFiles = useCallback((files: FileList | null) => {
    if (!files?.length) return;
    toast.success(`已选择 ${files.length} 个文件（上传 API 待对接）`);
    notifyComingSoon("数据集上传");
  }, []);

  function onDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragOver(false);
    onFiles(e.dataTransfer.files);
  }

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
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-background">
      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <div className="hidden shrink-0 md:flex md:h-full">
          <ShellSecondarySidebar>
            <ProjectSidebar
              projectName={project.name}
              projectType={projectType}
              visibility={visibility}
              active="upload"
              workspaceSlug={workspaceSlug}
            />
          </ShellSecondarySidebar>
        </div>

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
            <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto p-4 md:p-6">
              <div className="mb-4 flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-end">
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

              <div
                role="button"
                tabIndex={0}
                onDragEnter={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={onDrop}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") fileInputRef.current?.click();
                }}
                className={cn(
                  "flex min-h-[320px] flex-col items-center justify-center gap-6 rounded-[var(--radius-lg)] border-2 border-dashed p-8 text-center transition-colors",
                  dragOver
                    ? "border-primary bg-primary/5"
                    : "border-[var(--outline-variant)] bg-[var(--surface-container-high)]",
                )}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  className="hidden"
                  onChange={(e) => onFiles(e.target.files)}
                />
                <div className="flex size-14 items-center justify-center rounded-full bg-primary/15 text-primary">
                  <i className="far fa-arrow-up text-2xl" aria-hidden />
                </div>
                <div className="flex flex-col gap-2">
                  <h2 className="text-lg font-medium text-foreground">
                    拖放文件到此处上传，或：
                  </h2>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <Button
                      type="button"
                      variant="tonal"
                      className="gap-2 rounded-[var(--radius-full)]"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <i className="far fa-file text-xs" aria-hidden />
                      选择文件
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      className="gap-2 rounded-[var(--radius-full)]"
                      onClick={() => notifyComingSoon("选择文件夹")}
                    >
                      <i className="far fa-folder text-xs" aria-hidden />
                      选择文件夹
                    </Button>
                  </div>
                </div>

                <div className="flex w-full max-w-2xl flex-col gap-3">
                  <span className={pe.label}>支持的格式</span>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {SUPPORTED_FORMATS.map((f) => (
                      <div
                        key={f.title}
                        className="flex flex-col gap-1 rounded-[var(--radius-sm)] border border-[var(--outline-variant)] bg-card px-3 py-2 text-left"
                      >
                        <div className="flex items-center gap-2 text-sm font-medium text-foreground">
                          <i className={cn("far fa-fw text-primary", f.icon)} aria-hidden />
                          {f.title}
                        </div>
                        <span className="text-xs text-muted-foreground">{f.ext}</span>
                      </div>
                    ))}
                  </div>
                  <p className="font-mono text-[10px] text-muted-foreground">
                    *单文件最大 20MB，分辨率不超过 16,400 × 10,900 像素。
                  </p>
                </div>
              </div>
            </div>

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
          </div>
        </div>
      </div>
    </div>
  );
}
