import { useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { runInference } from "@/api/deploy";
import { validateWorkflow } from "@/api/workflow";
import { runSavedWorkflow } from "@/api/workflows";
import { workflowSpecToValidateBody } from "@/lib/workflowRunBody";
import { getWorkflowSnapshot, useWorkflowStore } from "@/stores/workflowStore";

export const WORKFLOW_RUN_MEDIA_TABS = [
  { id: "file" as const, label: "File", icon: "fa-file" },
  { id: "webcam" as const, label: "Webcam", icon: "fa-video-camera" },
  { id: "stream" as const, label: "Stream", icon: "fa-wave-square" },
];

export type WorkflowRunMediaTab = (typeof WORKFLOW_RUN_MEDIA_TABS)[number]["id"];

export function useWorkflowRun() {
  const { t } = useTranslation("workflows");
  const { urlSlug } = useParams<{ urlSlug: string }>();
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
      toast.error(t("toast.imageUrlRequired"));
      return;
    }
    const trimmed = url.trim();
    setPreviewUrl(trimmed);
    useWorkflowStore.getState().setRunMedia(null, trimmed);
    toast.success(t("toast.imageUrlLoaded"));
  };

  const handleTabChange = (id: WorkflowRunMediaTab) => {
    setTab(id);
    if (id === "webcam") toast.info(t("toast.webcamUnavailable"));
    if (id === "stream") toast.info(t("toast.streamUnavailable"));
  };

  const handleRun = async () => {
    const body = workflowSpecToValidateBody(getWorkflowSnapshot());
    const usesProjectDataset = body.nodes.some(
      (node) => node.type === "wave/dataset_import@v1",
    );
    if (!usesProjectDataset && !selectedFile && !previewUrl && !url.trim()) {
      toast.error(t("toast.uploadFirst"));
      return;
    }

    setRunning(true);
    try {
      const validation = await validateWorkflow(body);
      if (!validation.valid) {
        toast.error(
          validation.errors?.length
            ? validation.errors.join("；")
            : t("toast.workflowValidationFailed"),
        );
        return;
      }
      if (debugMode) {
        toast.info(t("toast.debugModeHint"));
      }
      if (usesProjectDataset) {
        if (!urlSlug || urlSlug === "custom-workflow") {
          toast.error("????????????????");
          return;
        }
        const result = await runSavedWorkflow(urlSlug);
        setLastResult([result.final_outputs]);
        if (result.status === "failed") {
          const error = result.steps.find((step) => step.status === "failed")?.error;
          toast.error(error || t("toast.runFailed"));
          return;
        }
        const annotations = result.final_outputs.annotations;
        const created =
          annotations && typeof annotations === "object" && "created" in annotations
            ? Number(annotations.created)
            : 0;
        toast.success(`??? ${created} ??????`);
      } else if (selectedFile) {
        const res = await runInference(selectedFile);
        setLastResult(res.predictions);
        toast.success(t("toast.runComplete", { count: res.predictions.length }));
      } else {
        toast.success(t("toast.runValidationPassed"));
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("toast.runFailed"));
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
