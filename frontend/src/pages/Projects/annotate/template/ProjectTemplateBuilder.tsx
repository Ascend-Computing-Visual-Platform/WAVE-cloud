import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { saveAnnotations as saveDatasetAnnotations } from "@/api/datasets";
import { useTemplateInlineCopilot } from "@/hooks/useTemplateInlineCopilot";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";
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
  recordDatasetJobFromSave,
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

function useTopTabs() {
  const { t } = useTranslation("projects");
  return useMemo(
    () =>
      [
        { id: "gallery" as const, label: t("template.gallery") },
        { id: "builder" as const, label: t("template.builder") },
      ] as const,
    [t],
  );
}

function TemplateTopTabs({
  active,
  onSelect,
  items,
  className,
}: {
  active: TopTab;
  onSelect: (id: TopTab) => void;
  items: readonly { id: TopTab; label: string; badge?: string }[];
  className?: string;
}) {
  return (
    <SegmentedControl
      role="tablist"
      value={active}
      onChange={onSelect}
      className={className}
      items={items.map((item) => ({
        value: item.id,
        label: (
          <>
            {item.label}
            {item.badge ? (
              <span className="ml-1 rounded-full bg-primary/15 px-1.5 py-0.5 text-[10px] font-medium text-primary">
                {item.badge}
              </span>
            ) : null}
          </>
        ),
        ariaLabel: item.label,
      }))}
    />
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
  const { t } = useTranslation("projects");
  if (!images.length) return null;

  const current = images[imageIndex];
  const canPrev = imageIndex > 0;
  const canNext = imageIndex < images.length - 1;

  return (
    <div className="mb-2 flex items-center gap-2 rounded-[var(--radius-sm)] bg-[var(--surface-container)] px-2 py-1.5">
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        className="shrink-0 rounded-full shadow-none"
        disabled={!canPrev}
        aria-label={t("template.prevImage")}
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
        aria-label={t("template.nextImage")}
        onClick={() => onIndexChange(imageIndex + 1)}
      >
        <i className="far fa-chevron-right text-xs" aria-hidden />
      </Button>
    </div>
  );
}

export type AnnotationSubmitConfig = {
  onSubmit: () => void | Promise<void>;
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
  const { t } = useTranslation("projects");
  const topTabs = useTopTabs();
  const canSave = Boolean(annotationSubmit?.hasAnyUnsaved && !annotationSubmit.saveDisabled);

  return (
    <div className="flex flex-wrap items-center gap-3">
      <TemplateTopTabs
        active={topTab}
        onSelect={onTopTabChange}
        items={topTabs}
      />
      {annotationSubmit ? (
        <Button
          type="button"
          size="toolbar"
          className="gap-2"
          disabled={!canSave}
          onClick={() => void annotationSubmit.onSubmit()}
        >
          <i className="far fa-check text-xs" aria-hidden />
          {t("template.saveAnnotations")}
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
  const { t } = useTranslation("projects");
  useProjectDataset(projectSlug);

  const [templateXml, setTemplateXml] = useState(DEFAULT_TEMPLATE);
  const [taskDataJson, setTaskDataJson] = useState(DEFAULT_TASK_DATA_JSON);
  const [workingByImageId, setWorkingByImageId] = useState<
    Record<string, LabelStudioPolygonResult[]>
  >(() => buildInitialWorkingAnnotations(projectSlug, batchId));
  const [dataPanelCollapsed, setDataPanelCollapsed] = useState(false);
  const [imageIndex, setImageIndex] = useState(0);

  const batchImages = useMemo(
    () => (batchId && projectSlug ? getBatchImages(projectSlug, batchId) : []),
    [batchId, projectSlug],
  );

  const useUploadImages = batchImages.length > 0;
  const currentBatchImage = useUploadImages ? batchImages[imageIndex] : null;

  const annotationResults = useMemo((): LabelStudioPolygonResult[] => {
    if (!useUploadImages || !currentBatchImage || !projectSlug) return [];
    const id = currentBatchImage.id;
    return workingByImageId[id] ?? getImageAnnotations(projectSlug, id);
  }, [useUploadImages, currentBatchImage, projectSlug, workingByImageId]);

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

  const handleImageIndexChange = useCallback((index: number) => {
    setImageIndex(index);
  }, []);

  const handleSubmitAnnotations = useCallback(async () => {
    if (!projectSlug || !useUploadImages) {
      toast.error(t("template.noImageToSave"));
      return;
    }

    const mergedWorking: Record<string, LabelStudioPolygonResult[]> = {
      ...workingByImageId,
    };
    if (currentBatchImage) {
      const latest = workingByImageId[currentBatchImage.id];
      if (latest) mergedWorking[currentBatchImage.id] = latest;
    }

    const parseError = getAnnotationResultsParseError(annotationOutputJson);
    if (parseError && currentBatchImage && isCurrentImageDirty(projectSlug, currentBatchImage.id, mergedWorking[currentBatchImage.id] ?? [])) {
      toast.error(parseError);
      return;
    }

    const changes: Array<{ imageId: string; name: string; working: LabelStudioPolygonResult[] }> = [];
    for (const img of batchImages) {
      const working = mergedWorking[img.id] ?? getImageAnnotations(projectSlug, img.id);
      if (!isCurrentImageDirty(projectSlug, img.id, working)) continue;

      const imgParseError = getAnnotationResultsParseError(JSON.stringify(working));
      if (imgParseError) {
        toast.error(`${img.name}: ${imgParseError}`);
        return;
      }
      changes.push({ imageId: img.id, name: img.name, working });
    }

    if (changes.length === 0) {
      toast.info(t("template.noChangesToSave"));
      return;
    }

    try {
      for (const change of changes) {
        const first = change.working[0];
        await saveDatasetAnnotations(projectSlug, {
          image_id: change.imageId,
          width: first?.original_width ?? 0,
          height: first?.original_height ?? 0,
          boxes: [],
          polygons: change.working.map((result) => ({
            id: result.id,
            polygonlabels: result.value.polygonlabels,
            label: result.value.polygonlabels?.[0],
            closed: result.value.closed,
            points: result.value.points,
          })),
        });
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "标注保存到服务器失败");
      return;
    }

    let savedPolygonCount = 0;
    const savedChanges: { imageId: string; polygonCount: number }[] = [];
    for (const change of changes) {
      saveImageAnnotations(projectSlug, change.imageId, change.working);
      savedPolygonCount += change.working.length;
      savedChanges.push({ imageId: change.imageId, polygonCount: change.working.length });
    }

    if (batchId) {
      recordDatasetJobFromSave(projectSlug, batchId, savedChanges);
    }

    setWorkingByImageId(mergedWorking);
    toast.success(
      savedPolygonCount > 0
        ? t("template.saveSuccessWithPolygons", {
            imageCount: changes.length,
            polygonCount: savedPolygonCount,
          })
        : t("template.saveSuccessNoPolygons", { imageCount: changes.length }),
    );
  }, [
    annotationOutputJson,
    batchImages,
    batchId,
    currentBatchImage,
    projectSlug,
    t,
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
      setWorkingByImageId((prev) => ({ ...prev, [currentBatchImage.id]: results }));
    },
    [currentBatchImage],
  );

  const handleAnnotationOutputChange = useCallback(
    (jsonText: string) => {
      if (getAnnotationResultsParseError(jsonText)) return;
      if (!currentBatchImage) return;
      const parsed = JSON.parse(jsonText) as LabelStudioPolygonResult[];
      setWorkingByImageId((prev) => ({ ...prev, [currentBatchImage.id]: parsed }));
    },
    [currentBatchImage],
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
            <i className="far fa-table-cells" aria-hidden />
          </div>
          <p className="text-base font-medium text-foreground">{t("template.galleryComingSoon")}</p>
          <p className="max-w-md text-sm text-muted-foreground">
            {t("template.galleryComingSoonDesc")}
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
                  onAnnotationsChange={handleAnnotationsChange}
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
