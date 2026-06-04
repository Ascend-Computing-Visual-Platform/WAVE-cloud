import { useRef, useState } from "react";
import { toast } from "sonner";
import { runInference } from "@/api/deploy";
import { validateWorkflow } from "@/api/workflow";
import { workflowSpecToValidateBody } from "@/lib/workflowRunBody";
import { getWorkflowSnapshot, useWorkflowStore } from "@/stores/workflowStore";

export const WORKFLOW_RUN_MEDIA_TABS = [
  { id: "file" as const, label: "File", icon: "fa-file" },
  { id: "webcam" as const, label: "Webcam", icon: "fa-webcam" },
  { id: "stream" as const, label: "Stream", icon: "fa-signal-stream" },
];

export type WorkflowRunMediaTab = (typeof WORKFLOW_RUN_MEDIA_TABS)[number]["id"];

export function useWorkflowRun() {
  const [tab, setTab] = useState<WorkflowRunMediaTab>("file");
  const [debugMode, setDebugMode] = useState(false);
  const [url, setUrl] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [lastResult, setLastResult] = useState<Array<Record<string, unknown>> | null>(
    null,
  );
  const [showVizHint, setShowVizHint] = useState(true);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedFile(file);
    const nextPreview = file.type.startsWith("image/") ? URL.createObjectURL(file) : null;
    if (file.type.startsWith("image/")) {
      setPreviewUrl(nextPreview);
    } else {
      setPreviewUrl(null);
    }
    useWorkflowStore.getState().setRunMedia(file, nextPreview);
  };

  const handleDropzoneClick = () => {
    fileInputRef.current?.click();
  };

  const handleUrlSubmit = () => {
    if (!url.trim()) {
      toast.error("请输入图片 URL");
      return;
    }
    const trimmed = url.trim();
    setPreviewUrl(trimmed);
    useWorkflowStore.getState().setRunMedia(null, trimmed);
    toast.success("已加载 URL 图片");
  };

  const handleTabChange = (id: WorkflowRunMediaTab) => {
    setTab(id);
    if (id === "webcam") toast.info("摄像头预览 - 功能开发中");
    if (id === "stream") toast.info("Stream - 功能开发中");
  };

  const handleRun = async () => {
    if (!selectedFile && !previewUrl && !url.trim()) {
      toast.error("请先上传图片或输入 URL");
      return;
    }

    const body = workflowSpecToValidateBody(getWorkflowSnapshot());

    setRunning(true);
    try {
      const validation = await validateWorkflow(body);
      if (!validation.valid) {
        toast.error(
          validation.errors?.length
            ? validation.errors.join("；")
            : "工作流校验未通过",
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

  return {
    tab,
    debugMode,
    setDebugMode,
    url,
    setUrl,
    selectedFile,
    previewUrl,
    running,
    lastResult,
    showVizHint,
    setShowVizHint,
    fileInputRef,
    handleFileSelect,
    handleDropzoneClick,
    handleUrlSubmit,
    handleTabChange,
    handleRun,
  };
}
