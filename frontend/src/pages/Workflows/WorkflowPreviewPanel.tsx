import { useRef, useState } from "react";

import { toast } from "sonner";

import { runInference } from "@/api/deploy";
import { validateWorkflow, type WorkflowBody } from "@/api/workflow";
import { Chip } from "@/components/ui/Chip";
import { getWorkflowSnapshot } from "@/stores/workflowStore";
import { notifyComingSoon } from "@/lib/uiFeedback";

const TABS = [
  { id: "file" as const, label: "File", icon: "fa-file" },
  { id: "webcam" as const, label: "Webcam", icon: "fa-video" },
  { id: "stream" as const, label: "Stream", icon: "fa-tower-broadcast" },
];

export function WorkflowPreviewPanel() {
  const [tab, setTab] = useState<"file" | "webcam" | "stream">("file");
  const [debugMode, setDebugMode] = useState(false);
  const [url, setUrl] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [lastResult, setLastResult] = useState<Array<Record<string, unknown>> | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedFile(file);
    if (file.type.startsWith("image/")) {
      setPreviewUrl(URL.createObjectURL(file));
    } else {
      setPreviewUrl(null);
    }
  };

  const handleDropzoneClick = () => {
    fileInputRef.current?.click();
  };

  const handleUrlSubmit = () => {
    if (!url.trim()) {
      toast.error("请输入图片 URL");
      return;
    }
    setPreviewUrl(url.trim());
    toast.success("已加载 URL 图片");
  };

  const handleRun = async () => {
    if (!selectedFile && !previewUrl && !url.trim()) {
      toast.error("请先上传图片或输入 URL");
      return;
    }
    const spec = getWorkflowSnapshot();
    const body: WorkflowBody = {
      nodes: spec.steps.map((s, i) => ({
        id: s.name || `step-${i}`,
        type: s.type,
        inputs: s.inputs,
        outputs: s.outputs,
      })),
      edges: [],
    };
    setRunning(true);
    try {
      const validation = await validateWorkflow(body);
      if (!validation.valid) {
        toast.error(
          validation.errors?.length ? validation.errors.join("；") : "工作流校验未通过",
        );
        return;
      }
      if (debugMode) {
        toast.info("Debug 模式：将返回所有中间块输出");
      }
      if (selectedFile) {
        const res = await runInference(selectedFile);
        setLastResult(res.predictions);
        toast.success(`运行完成（${res.predictions.length} 条结果）`);
      } else {
        toast.success("工作流校验通过（URL 预览模式暂无推理执行）");
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "运行失败");
    } finally {
      setRunning(false);
    }
  };

  const handleWebcam = () => {
    notifyComingSoon("摄像头输入");
  };

  const handleStream = () => {
    notifyComingSoon("视频流输入");
  };

  return (
    <div
      className="flex min-h-0 flex-1 flex-col overflow-hidden"
      style={{
        padding: "clamp(0.75rem, 2vw, 1.5rem)",
        background:
          "radial-gradient(rgb(167, 139, 250) 0%, rgb(238, 235, 255) 40%, rgb(255, 255, 255) 70%)",
      }}
    >
      <div
        className="mx-auto flex min-h-0 w-full min-w-0 max-w-[804px] flex-1 flex-col items-center"
        style={{ gap: "clamp(1.25rem, 2.5vw, 2.25rem)" }}
      >
        {/* Header */}
        <div className="flex w-full max-w-lg shrink-0 flex-col items-center text-center">
          <Chip color="purple" className="mb-2 sm:mb-3">Custom Workflow</Chip>
          <h2
            className="bg-gradient-to-b from-gray-900 to-gray-700 bg-clip-text font-semibold tracking-tight text-transparent"
            style={{
              fontSize: "clamp(1.25rem, 0.65rem + 2vw, 1.875rem)",
              lineHeight: 1.2,
            }}
          >
            Test Your Workflow
          </h2>
          <p
            className="mt-2 max-w-md text-pretty text-muted-foreground"
            style={{
              fontSize: "clamp(0.875rem, 0.7rem + 1vw, 1.0625rem)",
              lineHeight: 1.55,
            }}
          >
            Upload Images or Video to Test Your Workflow
          </p>
        </div>

        {/* Main card */}
        <div
          className="flex min-h-0 w-full min-w-0 flex-1 flex-col self-stretch"
          style={{ gap: "clamp(1.25rem, 2.5vw, 2.25rem)" }}
        >
          <div
            className="flex min-h-0 w-full min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-white/70 bg-background/80 shadow-[0_1px_0_rgba(255,255,255,0.9)_inset,0_12px_40px_-12px_rgba(91,33,182,0.18)] ring-1 ring-violet-950/5 backdrop-blur-md"
            style={{ padding: "clamp(0.875rem,2vw,1.375rem)" }}
          >
            <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
              <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-y-contain rounded-xl [-webkit-overflow-scrolling:touch] [scrollbar-width:thin]">
                <div className="flex min-h-0 min-w-0 shrink-0 flex-col gap-3 flex-1">
                  {/* Tabs */}
                  <div className="flex w-full min-w-0 items-center gap-1 overflow-x-auto rounded-lg bg-muted p-1">
                    {TABS.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        className={`flex min-h-[44px] flex-1 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-all duration-150 md:min-h-[34px] md:py-1.5 md:text-xs ${
                          tab === t.id
                            ? "bg-background text-violet-900 shadow-sm ring-1 ring-violet-200/70"
                            : "text-muted-foreground hover:bg-background/60 hover:text-foreground"
                        }`}
                        onClick={() => {
                          setTab(t.id);
                          if (t.id === "webcam") handleWebcam();
                          if (t.id === "stream") handleStream();
                        }}
                      >
                        <i className={`fas ${t.icon} shrink-0 text-xs md:text-[10px]`} />
                        {t.label}
                      </button>
                    ))}
                  </div>

                  {/* Upload area */}
                  <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                    <div className="relative flex min-h-0 flex-1 flex-col">
                      {/* Debug mode toggle */}
                      <button
                        type="button"
                        title="Include the output of every block in the response"
                        className="group absolute right-3 top-3 z-10 flex items-center gap-1.5 rounded-full bg-background/80 px-2.5 py-1 text-[11px] font-medium text-muted-foreground ring-1 ring-gray-200 backdrop-blur-sm transition-colors hover:bg-background hover:text-foreground"
                        onClick={() => setDebugMode(!debugMode)}
                      >
                        <span
                          className={`inline-block h-2 w-2 rounded-full transition-colors ${
                            debugMode
                              ? "bg-purple-500 group-hover:bg-purple-600"
                              : "bg-muted group-hover:bg-muted"
                          }`}
                        />
                        Debug mode
                      </button>

                      {/* Dropzone */}
                      <div
                        className="relative flex flex-col items-center justify-center rounded-xl border-2 border-dashed bg-background transition-colors min-h-0 flex-1 px-6 pb-4 pt-6 border-[#D1D5DB] hover:border-border cursor-pointer"
                        onClick={handleDropzoneClick}
                      >
                        <div className="flex flex-1 cursor-pointer flex-col items-center justify-center gap-4">
                          {previewUrl ? (
                            <img
                              src={previewUrl}
                              alt="Preview"
                              className="max-h-48 rounded-lg object-contain"
                            />
                          ) : (
                            <>
                              <div className="flex items-center justify-center bg-background shadow-sm h-12 w-12 rounded-xl">
                                <i className="fas fa-upload text-muted-foreground text-lg" />
                              </div>
                              <div className="text-center">
                                <p className="font-medium text-foreground text-sm">
                                  Upload a short video or image
                                </p>
                                <p className="mt-1 text-xs text-muted-foreground">
                                  We support .mp4, .mov, .jpg, .jpeg, .png, and .webp
                                </p>
                                <p className="text-xs text-muted-foreground">
                                  Videos will be trimmed to 20 seconds.
                                </p>
                              </div>
                            </>
                          )}
                          {selectedFile && (
                            <p className="text-xs text-muted-foreground">
                              已选择: {selectedFile.name}
                            </p>
                          )}
                        </div>
                        <div className="relative w-full pt-3">
                          <div className="flex items-center gap-2">
                            <div className="relative flex-1">
                              <i className="fas fa-link absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground" />
                              <input
                                type="text"
                                placeholder="or paste image URL"
                                className="w-full rounded-lg border bg-muted/50 py-2.5 pl-7 pr-8 text-sm text-foreground placeholder-gray-400 transition-colors focus:bg-background focus:outline-none focus:ring-1 md:py-1.5 md:text-xs border-border focus:border-purple-400 focus:ring-purple-400"
                                value={url}
                                onChange={(e) => setUrl(e.target.value)}
                                onClick={(e) => e.stopPropagation()}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") handleUrlSubmit();
                                }}
                              />
                            </div>
                            {url.trim() && (
                              <button
                                type="button"
                                className="shrink-0 rounded-lg bg-purple-600 px-3 py-2 text-xs font-medium text-white hover:bg-purple-700"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleUrlSubmit();
                                }}
                              >
                                加载
                              </button>
                            )}
                          </div>
                        </div>
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/*,video/*"
                          className="hidden"
                          onChange={handleFileSelect}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Run button */}
          <div className="flex w-full min-w-0 shrink-0 flex-col gap-2 pb-[max(0.25rem,env(safe-area-inset-bottom,0px))]">
            <button
              type="button"
              disabled={running}
              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-violet-600 to-violet-700 px-4 py-3.5 text-base font-semibold text-white shadow-md shadow-violet-600/25 ring-1 ring-violet-500/30 transition-all hover:from-violet-700 hover:to-violet-800 disabled:opacity-60 md:py-3 md:text-sm"
              onClick={() => void handleRun()}
            >
              {running ? "运行中…" : "Run Workflow"}
            </button>
            {lastResult && (
              <pre className="max-h-32 overflow-auto rounded-lg bg-muted/90 p-3 text-left text-xs text-foreground">
                {JSON.stringify(lastResult, null, 2)}
              </pre>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
