import { useState } from "react";
import {
  getAnnotationResultsParseError,
  getTaskDataParseError,
  MIN_ANNOTATION_OUTPUT_JSON,
  MIN_TASK_DATA_JSON,
} from "@/lib/previewAnnotations";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/ResizablePanels";
import { ProjectTemplateCodeEditor } from "./ProjectTemplateCodeEditor";
import "./project-template-data-panel.css";

export function ProjectTemplateDataPanel({
  taskDataJson,
  onTaskDataChange,
  annotationOutputJson,
  onAnnotationOutputChange,
  collapsed,
  onToggleCollapsed,
  layoutKey,
}: {
  taskDataJson: string;
  onTaskDataChange: (value: string) => void;
  annotationOutputJson: string;
  onAnnotationOutputChange: (value: string) => void;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  layoutKey?: string | number;
}) {
  const [inputError, setInputError] = useState<string | null>(null);
  const [outputError, setOutputError] = useState<string | null>(null);

  const handleInputChange = (value: string) => {
    onTaskDataChange(value);
    setInputError(getTaskDataParseError(value));
  };

  const handleOutputChange = (value: string) => {
    onAnnotationOutputChange(value);
    setOutputError(getAnnotationResultsParseError(value));
  };

  if (collapsed) {
    return (
      <div className="tpl-data-panel tpl-data-panel--collapsed">
        <button
          type="button"
          className="tpl-data-panel__expand-btn"
          aria-label="展开 Data Input / Output"
          onClick={onToggleCollapsed}
        >
          <i className="far fa-chevron-up text-[10px]" aria-hidden />
          <span>Data Input / Output</span>
        </button>
      </div>
    );
  }

  return (
    <div className="tpl-data-panel">
      <div className="tpl-data-panel__header">
        <div className="tpl-data-panel__titles">
          <span className="tpl-data-panel__title">Data Input</span>
          <span className="tpl-data-panel__title-divider" aria-hidden />
          <span className="tpl-data-panel__title">Data Output</span>
        </div>
        <button
          type="button"
          className="tpl-data-panel__collapse-btn"
          aria-label="折叠面板"
          onClick={onToggleCollapsed}
        >
          <i className="far fa-chevron-down text-[10px]" aria-hidden />
        </button>
      </div>

      <ResizablePanelGroup orientation="horizontal" className="tpl-data-panel__body">
        <ResizablePanel defaultSize={50} minSize={20} className="tpl-data-panel__pane">
          <ProjectTemplateCodeEditor
            value={taskDataJson}
            onChange={handleInputChange}
            language="json"
            title="Data Input"
            hideHeader
            borderless
            showLint
            error={inputError}
            restoreOnBlurIfEmpty={MIN_TASK_DATA_JSON}
            layoutKey={layoutKey}
            className="h-full min-h-0"
          />
        </ResizablePanel>
        <ResizableHandle />
        <ResizablePanel defaultSize={50} minSize={20} className="tpl-data-panel__pane">
          <ProjectTemplateCodeEditor
            value={annotationOutputJson}
            onChange={handleOutputChange}
            language="json"
            title="Data Output"
            hideHeader
            borderless
            showLint
            error={outputError}
            restoreOnBlurIfEmpty={MIN_ANNOTATION_OUTPUT_JSON}
            layoutKey={layoutKey}
            className="h-full min-h-0"
          />
        </ResizablePanel>
      </ResizablePanelGroup>
    </div>
  );
}
