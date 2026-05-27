import { useCallback, useEffect, useState } from "react";
import { useTemplateInlineCopilot } from "@/hooks/useTemplateInlineCopilot";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import {
  DEFAULT_TASK_DATA_JSON,
  getAnnotationResultsParseError,
  parseTaskDataImageUrl,
  type LabelStudioPolygonResult,
} from "@/lib/previewAnnotations";
import { addLabelToTemplateXml, MIN_PROJECT_TEMPLATE_XML, removeLabelFromTemplateXml } from "@/lib/projectTemplateXml";
import { pe } from "./projectM3Classes";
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

export function ProjectTemplateTopControls({
  topTab,
  onTopTabChange,
  advancedMode,
  onAdvancedModeChange,
}: {
  topTab: TopTab;
  onTopTabChange: (tab: TopTab) => void;
  advancedMode: boolean;
  onAdvancedModeChange: (value: boolean) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <M3SegmentedButton<TopTab>
        active={topTab}
        onSelect={onTopTabChange}
        items={TOP_TABS}
      />
      <div className="flex items-center gap-1.5">
        <Label htmlFor="annotate-advanced" className={pe.m3SwitchLabel}>
          高级模式
        </Label>
        <Switch
          id="annotate-advanced"
          size="sm"
          checked={advancedMode}
          onCheckedChange={onAdvancedModeChange}
        />
      </div>
    </div>
  );
}

export function ProjectTemplateBuilder({
  workspaceSlug,
  projectSlug,
  topTab,
}: {
  workspaceSlug?: string;
  projectSlug?: string;
  topTab: TopTab;
}) {
  const [templateXml, setTemplateXml] = useState(DEFAULT_TEMPLATE);
  const [taskDataJson, setTaskDataJson] = useState(DEFAULT_TASK_DATA_JSON);
  const [taskImageUrl, setTaskImageUrl] = useState<string | null>(() =>
    parseTaskDataImageUrl(DEFAULT_TASK_DATA_JSON),
  );
  const [annotationResults, setAnnotationResults] = useState<LabelStudioPolygonResult[]>([]);
  const [annotationOutputJson, setAnnotationOutputJson] = useState("[]");
  const [dataPanelCollapsed, setDataPanelCollapsed] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setTaskImageUrl(parseTaskDataImageUrl(taskDataJson));
    }, 300);
    return () => clearTimeout(timer);
  }, [taskDataJson]);

  const handleAnnotationsChange = useCallback((results: LabelStudioPolygonResult[]) => {
    setAnnotationResults(results);
    setAnnotationOutputJson(JSON.stringify(results, null, 2));
  }, []);

  const handleAnnotationOutputChange = useCallback((jsonText: string) => {
    setAnnotationOutputJson(jsonText);
    if (getAnnotationResultsParseError(jsonText)) return;
    const parsed = JSON.parse(jsonText) as LabelStudioPolygonResult[];
    setAnnotationResults(parsed);
  }, []);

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
                <ProjectTemplatePreview
                  workspaceSlug={workspaceSlug}
                  projectSlug={projectSlug}
                  taskImageUrl={taskImageUrl}
                  templateXml={templateXml}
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
            taskDataJson={taskDataJson}
            onTaskDataChange={setTaskDataJson}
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
