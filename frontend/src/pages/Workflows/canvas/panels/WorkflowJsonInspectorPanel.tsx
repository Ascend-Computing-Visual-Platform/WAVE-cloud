import { useMemo, useCallback, type SyntheticEvent } from "react";
import CodeMirror from "@uiw/react-codemirror";
import { json } from "@codemirror/lang-json";
import { EditorView } from "@codemirror/view";
import { cn } from "@/lib/utils";
import { getVscodeEditorExtensions } from "@/lib/vscodeEditorTheme";
import { useResolvedTheme } from "@/hooks/useResolvedTheme";
import {
  loadWorkflowJsonInspectorLayout,
  saveWorkflowJsonInspectorLayout,
} from "./panelLayouts";
import { useWorkflowJsonFloatingLayout } from "./useWorkflowJsonFloatingLayout";
import "./workflow-json-panel.css";

/** 与 WorkflowJsonPanel 同款的可拖拽悬浮窗，只读，随明暗主题切换编辑器配色 */
export function WorkflowJsonInspectorPanel({
  title,
  value,
  onClose,
  className,
}: {
  title: string;
  value: string;
  onClose: () => void;
  className?: string;
}) {
  const resolvedTheme = useResolvedTheme();
  const { panelRef, editorWrapRef, layout, editorHeight, startDrag } =
    useWorkflowJsonFloatingLayout(
      loadWorkflowJsonInspectorLayout,
      saveWorkflowJsonInspectorLayout,
    );

  const extensions = useMemo(
    () => [
      json(),
      EditorView.editable.of(false),
      ...getVscodeEditorExtensions(resolvedTheme),
    ],
    [resolvedTheme],
  );

  const stopCanvasInteraction = useCallback((event: SyntheticEvent) => {
    event.stopPropagation();
  }, []);

  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- stop React Flow canvas from capturing panel input
    <div
      ref={panelRef}
      role="dialog"
      aria-label={title}
      className={cn(
        "workflow-json-panel workflow-panel pointer-events-auto absolute z-[61] flex min-h-0 flex-col shadow-none",
        className,
      )}
      style={{
        left: layout.x,
        top: layout.y,
        width: layout.width,
        height: layout.height,
      }}
      onMouseDown={stopCanvasInteraction}
      onPointerDown={stopCanvasInteraction}
      onWheel={stopCanvasInteraction}
      onDoubleClick={stopCanvasInteraction}
    >
      <div
        className="flex shrink-0 cursor-grab items-center justify-between border-b border-[var(--divider)] px-3 py-2 active:cursor-grabbing"
        onPointerDown={(e) => startDrag("move", e)}
      >
        <span className="flex min-w-0 items-center gap-2 text-xs font-medium text-foreground select-none">
          <i className="far fa-grip-dots-vertical shrink-0 text-[10px] text-muted-foreground" aria-hidden />
          <span className="truncate">{title}</span>
        </span>
        <button
          type="button"
          className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-[var(--state-hover)] hover:text-foreground"
          aria-label="关闭"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={onClose}
        >
          <i className="far fa-times text-xs" aria-hidden />
        </button>
      </div>

      <div ref={editorWrapRef} className="min-h-0 flex-1 overflow-hidden">
        <CodeMirror
          value={value}
          height={`${editorHeight}px`}
          className="workflow-json-cm text-left"
          extensions={extensions}
          editable={false}
          basicSetup={{
            lineNumbers: true,
            foldGutter: true,
            highlightActiveLine: false,
            bracketMatching: true,
          }}
        />
      </div>

      <button
        type="button"
        className="absolute bottom-0 right-0 z-10 flex h-5 w-5 cursor-se-resize items-end justify-end border-0 bg-transparent p-0.5 text-muted-foreground"
        aria-label="调整面板大小"
        onPointerDown={(e) => startDrag("resize", e)}
      >
        <span className="block h-2.5 w-2.5 border-b-2 border-r-2 border-current opacity-60" aria-hidden />
      </button>
    </div>
  );
}
