import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { useTemplateInlineCopilot } from "@/hooks/useTemplateInlineCopilot";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  buildTaskDataJsonFromImage,
  DEFAULT_TASK_DATA_JSON,
  getAnnotationResultsParseError,
  parseTaskDataImageUrl,
  type LabelStudioPolygonResult,
} from "@/lib/previewAnnotations";
import { addLabelToTemplateXml, MIN_PROJECT_TEMPLATE_XML, removeLabelFromTemplateXml } from "@/lib/projectTemplateXml";
import {
  batchHasUnsavedAnnotations,
  buildInitialWorkingAnnotations,
  isCurrentImageDirty,
} from "../annotationSessionUtils";
import {
  getBatchImages,
  getImageAnnotations,
  saveImageAnnotations,
  type ProjectImage,
} from "../../shared/projectDatasetStore";
import { useProjectDataset } from "../../shared/useProjectDataset";
import { pe } from "../../shared/projectM3Classes";
import { ProjectTemplateCodeEditor } from "./ProjectTemplateCodeEditor";
import { ProjectTemplateDataPanel } from "./ProjectTemplateDataPanel";
import { ProjectTemplatePreview } from "./ProjectTemplatePreview";

const DEFAULT_TEMPLATE = `<View>
  <Image name="image" value="$image"/>
  <PolygonLabels name="label" toName="image">
    <Label value="Airbus" background="blue"/>
    <Label value="Boeing" background="red"/>
  </PolygonLabels>
</View>`;

type TopTab = "gallery" | "builder";

export type { TopTab };

const TOP_TABS = [
  { id: "gallery" as const, label: "模板库" },
  { id: "builder" as const, label: "模板构建" },
] as const;

function M3SegmentedButton<T extends string>({
  active,
  onSelect,
  items,
  className,
}: {
  active: T;
  onSelect: (id: T) => void;
  items: readonly { id: T; label: string; badge?: string }[];
  className?: string;
}) {
  return (
    <div className={cn(pe.m3SegmentedTrack, className)} role="tablist">
      {items.map((item) => {
        const selected = active === item.id;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={selected}
            className={cn(pe.m3SegmentedItem, selected && pe.m3SegmentedItemActive)}
            onClick={() => onSelect(item.id)}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}

function BatchImageNavigator({
  images,
  imageIndex,
  onIndexChange,
}: {
  images: ProjectImage[];
  imageIndex: number;
  onIndexChange: (index: number) => void;
}) {
  if (!images.length) return null;

  const current = images[imageIndex];
  const canPrev = imageIndex > 0;
  const canNext = imageIndex < images.length - 1;

  return (
    <div className="mb-2 flex items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--outline-variant)] bg-card px-2 py-1.5">
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        className="shrink-0 rounded-full shadow-none"
        disabled={!canPrev}
        aria-label="上一张"
        onClick={() => onIndexChange(imageIndex - 1)}
      >
        <i className="far fa-chevron-left text-xs" aria-hidden />
      </Button>
      <div className="min-w-0 flex-1 text-center">
        <p className="truncate font-mono text-[11px] text-muted-foreground">
          {images.length > 1 ? `${imageIndex + 1} / ${images.length} · ` : ""}
          {current?.name ?? ""}
        </p>
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        className="shrink-0 rounded-full shadow-none"
        disabled={!canNext}
        aria-label="下一张"
        onClick={() => onIndexChange(imageIndex + 1)}
      >
        <i className="far fa-chevron-right text-xs" aria-hidden />
      </Button>
    </div>
  );
}

export type AnnotationSubmitConfig = {
  onSubmit: () => void;
  /** 当前图像有未保存修改 */
  hasUnsaved: boolean;
  /** 批次内任意图像有未保存修改（控制保存按钮可点击与离开确认） */
  hasAnyUnsaved: boolean;
  saveDisabled: boolean;
};

export function ProjectTemplateTopControls({
  topTab,
  onTopTabChange,
  annotationSubmit,
}: {
  topTab: TopTab;
  onTopTabChange: (tab: TopTab) => void;
  annotationSubmit?: AnnotationSubmitConfig | null;
}) {
  const canSave = Boolean(annotationSubmit?.hasAnyUnsaved && !annotationSubmit.saveDisabled);

  return (
    <div className="flex flex-wrap items-center gap-3">
      <M3SegmentedButton<TopTab>
        active={topTab}
        onSelect={onTopTabChange}
        items={TOP_TABS}
      />
      {annotationSubmit ? (
        <Button
          type="button"
          size="sm"
          className="gap-2 rounded-[var(--radius-full)] shadow-none"
          disabled={!canSave}
          onClick={annotationSubmit.onSubmit}
        >
          <i className="far fa-check text-xs" aria-hidden />
          保存标注
        </Button>
      ) : null}
    </div>
  );
}

export function ProjectTemplateBuilder({
  workspaceSlug,
  projectSlug,
  topTab,
  batchId,
  onSubmitConfigChange,
}: {
  workspaceSlug?: string;
  projectSlug?: string;
  topTab: TopTab;
  batchId?: string;
  onSubmitConfigChange?: (config: AnnotationSubmitConfig | null) => void;
}) {
  useProjectDataset(projectSlug);

  const [templateXml, setTemplateXml] = useState(DEFAULT_TEMPLATE);
  const [taskDataJson, setTaskDataJson] = useState(DEFAULT_TASK_DATA_JSON);
  const [workingByImageId, setWorkingByImageId] = useState<
    Record<string, LabelStudioPolygonResult[]>
  >(() => buildInitialWorkingAnnotations(projectSlug, batchId));
  const [dataPanelCollapsed, setDataPanelCollapsed] = useState(false);
  const [imageIndex, setImageIndex] = useState(0);
  const annotationHandlersRef = useRef(
    new Map<string, (results: LabelStudioPolygonResult[]) => void>(),
  );
  const latestByImageIdRef = useRef<Record<string, LabelStudioPolygonResult[]>>({});

  const getAnnotationChangeHandler = useCallback((imageId: string) => {
    let handler = annotationHandlersRef.current.get(imageId);
    if (!handler) {
      handler = (results: LabelStudioPolygonResult[]) => {
        latestByImageIdRef.current[imageId] = results;
        setWorkingByImageId((prev) => ({ ...prev, [imageId]: results }));
      };
      annotationHandlersRef.current.set(imageId, handler);
    }
    return handler;
  }, []);

  const batchImages = useMemo(
    () => (batchId && projectSlug ? getBatchImages(projectSlug, batchId) : []),
    [batchId, projectSlug],
  );

  const useUploadImages = batchImages.length > 0;
  const currentBatchImage = useUploadImages ? batchImages[imageIndex] : null;

  const annotationResults = useMemo((): LabelStudioPolygonResult[] => {
    if (!useUploadImages || !currentBatchImage) return [];
    const id = currentBatchImage.id;
    return workingByImageId[id] ?? latestByImageIdRef.current[id] ?? [];
  }, [useUploadImages, currentBatchImage, workingByImageId]);

  const annotationOutputJson = useMemo(
    () => JSON.stringify(annotationResults, null, 2),
    [annotationResults],
  );

  const hasAnyUnsaved = useMemo(() => {
    if (!useUploadImages || !projectSlug) return false;
    return batchHasUnsavedAnnotations(projectSlug, batchImages, workingByImageId);
  }, [batchImages, projectSlug, useUploadImages, workingByImageId]);

  const isCurrentDirty = useMemo(() => {
    if (!projectSlug || !currentBatchImage) return false;
    return isCurrentImageDirty(projectSlug, currentBatchImage.id, annotationResults);
  }, [annotationResults, currentBatchImage, projectSlug]);

  const previewTaskDataJson = currentBatchImage
    ? buildTaskDataJsonFromImage(currentBatchImage.previewUrl, currentBatchImage.name)
    : taskDataJson;

  const previewTaskImageUrl = currentBatchImage?.previewUrl ?? parseTaskDataImageUrl(taskDataJson);

  const handleImageIndexChange = useCallback(
    (index: number) => {
      if (currentBatchImage) {
        const id = currentBatchImage.id;
        const latest = latestByImageIdRef.current[id] ?? workingByImageId[id];
        if (latest) {
          setWorkingByImageId((prev) => ({ ...prev, [id]: latest }));
        }
      }
      setImageIndex(index);
    },
    [currentBatchImage, workingByImageId],
  );

  const handleSubmitAnnotations = useCallback(() => {
    if (!projectSlug || !useUploadImages) {
      toast.error("当前没有可保存的图像");
      return;
    }

    const mergedWorking: Record<string, LabelStudioPolygonResult[]> = {
      ...workingByImageId,
      ...latestByImageIdRef.current,
    };
    if (currentBatchImage) {
      const latest =
        latestByImageIdRef.current[currentBatchImage.id] ??
        workingByImageId[currentBatchImage.id];
      if (latest) mergedWorking[currentBatchImage.id] = latest;
    }

    const parseError = getAnnotationResultsParseError(annotationOutputJson);
    if (parseError && currentBatchImage && isCurrentImageDirty(projectSlug, currentBatchImage.id, mergedWorking[currentBatchImage.id] ?? [])) {
      toast.error(parseError);
      return;
    }

    let savedImageCount = 0;
    let savedPolygonCount = 0;

    for (const img of batchImages) {
      const working = mergedWorking[img.id] ?? getImageAnnotations(projectSlug, img.id);
      if (!isCurrentImageDirty(projectSlug, img.id, working)) continue;

      const imgParseError = getAnnotationResultsParseError(JSON.stringify(working));
      if (imgParseError) {
        toast.error(`${img.name}: ${imgParseError}`);
        return;
      }

      saveImageAnnotations(projectSlug, img.id, working);
      savedImageCount += 1;
      savedPolygonCount += working.length;
    }

    if (savedImageCount === 0) {
      toast.info("没有需要保存的修改");
      return;
    }

    setWorkingByImageId(mergedWorking);
    toast.success(
      savedPolygonCount > 0
        ? `已保存 ${savedImageCount} 张图像，共 ${savedPolygonCount} 处标注`
        : `已保存 ${savedImageCount} 张图像（无标注）`,
    );
  }, [
    annotationOutputJson,
    batchImages,
    currentBatchImage,
    projectSlug,
    useUploadImages,
    workingByImageId,
  ]);

  useEffect(() => {
    if (!onSubmitConfigChange) return;
    if (!useUploadImages || !currentBatchImage) {
      onSubmitConfigChange(null);
      return;
    }
    onSubmitConfigChange({
      onSubmit: handleSubmitAnnotations,
      hasUnsaved: isCurrentDirty,
      hasAnyUnsaved,
      saveDisabled: Boolean(getAnnotationResultsParseError(annotationOutputJson)),
    });
    return () => onSubmitConfigChange(null);
  }, [
    annotationOutputJson,
    currentBatchImage,
    handleSubmitAnnotations,
    hasAnyUnsaved,
    isCurrentDirty,
    onSubmitConfigChange,
    useUploadImages,
  ]);

  const handleAnnotationsChange = useCallback(
    (results: LabelStudioPolygonResult[]) => {
      if (!currentBatchImage) return;
      getAnnotationChangeHandler(currentBatchImage.id)(results);
    },
    [currentBatchImage, getAnnotationChangeHandler],
  );

  const handleAnnotationOutputChange = useCallback(
    (jsonText: string) => {
      if (getAnnotationResultsParseError(jsonText)) return;
      if (!currentBatchImage) return;
      const parsed = JSON.parse(jsonText) as LabelStudioPolygonResult[];
      getAnnotationChangeHandler(currentBatchImage.id)(parsed);
    },
    [currentBatchImage, getAnnotationChangeHandler],
  );

  const handleRemoveLabel = useCallback((labelValue: string) => {
    setTemplateXml((prev) => removeLabelFromTemplateXml(prev, labelValue));
  }, []);

  const handleAddLabel = useCallback(() => {
    setTemplateXml((prev) => addLabelToTemplateXml(prev));
  }, []);

  const {
    submitPrompt: submitInlineCopilot,
    busy: inlineCopilotBusy,
    error: inlineCopilotError,
    agentHistoryHref,
  } = useTemplateInlineCopilot({
    workspaceSlug,
    projectSlug,
    currentXml: templateXml,
    onApplyXml: setTemplateXml,
  });

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
        <div
          className={cn(
            "flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center",
            topTab === "gallery" ? "relative z-10" : "pointer-events-none invisible absolute inset-0",
          )}
          aria-hidden={topTab !== "gallery"}
        >
          <div className={pe.iconFrame}>
            <i className="far fa-grid-2" aria-hidden />
          </div>
          <p className="text-base font-medium text-foreground">模板库即将上线</p>
          <p className="max-w-md text-sm text-muted-foreground">
            可从常用计算机视觉任务模板快速开始；当前请使用「模板构建」自定义配置。
          </p>
        </div>

        <div
          className={cn(
            "flex min-h-0 flex-1 flex-col overflow-hidden",
            topTab === "builder" ? "relative z-10" : "pointer-events-none invisible absolute inset-0",
          )}
          aria-hidden={topTab !== "builder"}
        >
          <div
            className={cn(
              "flex min-h-0 flex-col overflow-hidden",
              dataPanelCollapsed ? "flex-1" : "shrink-0",
            )}
          >
            <div
              className={cn(
                "grid grid-cols-1 gap-0 xl:grid-cols-[minmax(300px,1.45fr)_minmax(0,1fr)] xl:items-stretch",
                dataPanelCollapsed && "h-full min-h-0",
              )}
            >
              <div className="flex min-w-0 flex-col bg-[var(--surface-container-low)] p-3">
                {useUploadImages ? (
                  <BatchImageNavigator
                    images={batchImages}
                    imageIndex={imageIndex}
                    onIndexChange={handleImageIndexChange}
                  />
                ) : null}
                <ProjectTemplatePreview
                  workspaceSlug={workspaceSlug}
                  projectSlug={projectSlug}
                  taskImageUrl={previewTaskImageUrl}
                  templateXml={templateXml}
                  skipApiImageLoad={useUploadImages}
                  onRemoveLabel={handleRemoveLabel}
                  onAddLabel={handleAddLabel}
                  annotationResults={annotationResults}
                  onAnnotationsChange={
                    currentBatchImage
                      ? getAnnotationChangeHandler(currentBatchImage.id)
                      : handleAnnotationsChange
                  }
                />
              </div>

              <div
                className={cn(
                  "flex min-h-0 min-w-0 flex-col overflow-hidden bg-[var(--surface-container-lowest,var(--background))]",
                  dataPanelCollapsed ? "h-full" : "xl:min-h-full",
                )}
              >
                <div className="flex min-h-0 flex-1 flex-col overflow-hidden p-3">
                  <ProjectTemplateCodeEditor
                    value={templateXml}
                    onChange={setTemplateXml}
                    borderless
                    inlineCopilot
                    inlineCopilotSubmit={submitInlineCopilot}
                    inlineCopilotBusy={inlineCopilotBusy}
                    inlineCopilotError={inlineCopilotError}
                    inlineCopilotAgentHref={agentHistoryHref}
                    restoreOnBlurIfEmpty={MIN_PROJECT_TEMPLATE_XML}
                    layoutKey={topTab}
                    className="min-h-0 flex-1"
                  />
                </div>
              </div>
            </div>
          </div>
          <ProjectTemplateDataPanel
            taskDataJson={previewTaskDataJson}
            onTaskDataChange={useUploadImages ? () => {} : setTaskDataJson}
            annotationOutputJson={annotationOutputJson}
            onAnnotationOutputChange={handleAnnotationOutputChange}
            collapsed={dataPanelCollapsed}
            onToggleCollapsed={() => setDataPanelCollapsed((v) => !v)}
            layoutKey={topTab}
          />
        </div>
      </div>
    </div>
  );
}
