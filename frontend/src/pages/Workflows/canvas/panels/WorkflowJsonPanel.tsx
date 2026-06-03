import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import CodeMirror from "@uiw/react-codemirror";
import { json } from "@codemirror/lang-json";
import { EditorView } from "@codemirror/view";
import type { Edge, Node } from "@xyflow/react";
import { cn } from "@/lib/utils";
import { getVscodeEditorExtensions } from "@/lib/vscodeEditorTheme";
import { useResolvedTheme } from "@/hooks/useResolvedTheme";
import { workflowJsonEditorLinter } from "@/lib/workflowJsonLinter";
import {
  applyWorkflowEditorDocument,
  formatWorkflowEditorJson,
  MIN_WORKFLOW_JSON,
  parseWorkflowEditorJson,
  tryRepairWorkflowJson,
  validateWorkflowEditorDocument,
  workflowToEditorDocument,
} from "@/lib/workflowEditorJson";
import type { RFNodeData } from "@/types/workflow";
import type { WorkflowSpec } from "@/types/workspace";
import {
  clampWorkflowJsonPanelLayout,
  loadWorkflowJsonPanelLayout,
  saveWorkflowJsonPanelLayout,
  type WorkflowJsonPanelLayout,
} from "./panelLayouts";
import "./workflow-json-panel.css";

const APPLY_DEBOUNCE_MS = 400;

type DragMode = "move" | "resize" | null;

export function WorkflowJsonPanel({
  workflow,
  nodes,
  edges,
  onClose,
  setWorkflow,
  syncFromFlow,
  className,
}: {
  workflow: WorkflowSpec;
  nodes: Node<RFNodeData>[];
  edges: Edge[];
  onClose: () => void;
  setWorkflow: (wf: WorkflowSpec) => void;
  syncFromFlow: (nodes: Node<RFNodeData>[], edges: Edge[]) => void;
  className?: string;
}) {
  const doc = useMemo(
    () => workflowToEditorDocument(workflow, nodes, edges),
    [workflow, nodes, edges],
  );
  const serialized = useMemo(() => formatWorkflowEditorJson(doc), [doc]);

  const [value, setValue] = useState(serialized);
  const [parseError, setParseError] = useState<string | null>(null);
  const [layout, setLayout] = useState<WorkflowJsonPanelLayout>(() =>
    loadWorkflowJsonPanelLayout(),
  );

  const panelRef = useRef<HTMLDivElement>(null);
  const editorWrapRef = useRef<HTMLDivElement>(null);
  const [editorHeight, setEditorHeight] = useState(200);
  const editorViewRef = useRef<EditorView | null>(null);
  const isDirtyRef = useRef(false);
  const applyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastExternalSerializedRef = useRef(serialized);
  const applyTextRef = useRef<(text: string) => boolean>(() => false);

  const dragRef = useRef<{
    mode: DragMode;
    startX: number;
    startY: number;
    origin: WorkflowJsonPanelLayout;
  } | null>(null);

  useEffect(() => {
    if (isDirtyRef.current) return;
    if (serialized === lastExternalSerializedRef.current) return;
    lastExternalSerializedRef.current = serialized;
    setValue(serialized);
    setParseError(null);
  }, [serialized]);

  useEffect(
    () => () => {
      if (applyTimerRef.current) clearTimeout(applyTimerRef.current);
    },
    [],
  );

  const clampToParent = useCallback((next: WorkflowJsonPanelLayout) => {
    const parent = panelRef.current?.offsetParent as HTMLElement | null;
    const bounds = parent?.getBoundingClientRect();
    if (!bounds) return next;
    return clampWorkflowJsonPanelLayout(next, {
      width: bounds.width,
      height: bounds.height,
    });
  }, []);

  useEffect(() => {
    const parent = panelRef.current?.offsetParent as HTMLElement | null;
    if (!parent) return;
    const ro = new ResizeObserver(() => {
      setLayout((prev) => clampToParent(prev));
    });
    ro.observe(parent);
    setLayout((prev) => clampToParent(prev));
    return () => ro.disconnect();
  }, [clampToParent]);

  useEffect(() => {
    const el = editorWrapRef.current;
    if (!el) return;
    const measure = () => {
      const h = Math.floor(el.getBoundingClientRect().height);
      if (h > 0) setEditorHeight(h);
      editorViewRef.current?.requestMeasure();
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [layout.width, layout.height, parseError]);

  useEffect(() => {
    const onPointerMove = (event: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag?.mode) return;

      const dx = event.clientX - drag.startX;
      const dy = event.clientY - drag.startY;

      if (drag.mode === "move") {
        setLayout(
          clampToParent({
            ...drag.origin,
            x: drag.origin.x + dx,
            y: drag.origin.y + dy,
          }),
        );
      } else {
        setLayout(
          clampToParent({
            ...drag.origin,
            width: drag.origin.width + dx,
            height: drag.origin.height + dy,
          }),
        );
      }
    };

    const onPointerUp = () => {
      if (!dragRef.current?.mode) return;
      dragRef.current = null;
      setLayout((prev) => {
        const clamped = clampToParent(prev);
        saveWorkflowJsonPanelLayout(clamped);
        return clamped;
      });
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
    };
  }, [clampToParent]);

  const startDrag = useCallback(
    (mode: Exclude<DragMode, null>, event: ReactPointerEvent) => {
      event.preventDefault();
      event.stopPropagation();
      dragRef.current = {
        mode,
        startX: event.clientX,
        startY: event.clientY,
        origin: layout,
      };
      (event.target as HTMLElement).setPointerCapture?.(event.pointerId);
    },
    [layout],
  );

  const applyText = useCallback(
    (text: string) => {
      try {
        const parsed = parseWorkflowEditorJson(text);
        const schemaError = validateWorkflowEditorDocument(parsed);
        if (schemaError) {
          setParseError(schemaError);
          return false;
        }
        applyWorkflowEditorDocument(parsed, setWorkflow, syncFromFlow);
        isDirtyRef.current = false;
        lastExternalSerializedRef.current = formatWorkflowEditorJson(parsed);
        setParseError(null);
        return true;
      } catch (e) {
        const msg = e instanceof Error ? e.message : "JSON 解析失败";
        setParseError(msg);
        return false;
      }
    },
    [setWorkflow, syncFromFlow],
  );

  // 保持 ref 与 applyText 同步
  useEffect(() => {
    applyTextRef.current = applyText;
  }, [applyText]);

  const resolvedTheme = useResolvedTheme();

  const extensions = useMemo(
    () => [
      json(),
      ...workflowJsonEditorLinter(),
      ...getVscodeEditorExtensions(resolvedTheme),
      // eslint-disable-next-line -- ref is only accessed in event handler, not during render
      EditorView.domEventHandlers({
        blur(_event, view) {
          const text = view.state.doc.toString();
          if (!text.trim()) {
            setValue(MIN_WORKFLOW_JSON);
            applyTextRef.current(MIN_WORKFLOW_JSON);
            return false;
          }
          // 内容有 JSON 语法错误时尝试最小改动修复
          try {
            const parsed: unknown = JSON.parse(text);
            if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
              setValue(MIN_WORKFLOW_JSON);
              applyTextRef.current(MIN_WORKFLOW_JSON);
            }
          } catch {
            const repaired = tryRepairWorkflowJson(text);
            if (repaired) {
              setValue(repaired);
              applyTextRef.current(repaired);
            } else {
              setValue(MIN_WORKFLOW_JSON);
              applyTextRef.current(MIN_WORKFLOW_JSON);
            }
          }
          return false;
        },
      }),
    ],
    [resolvedTheme],
  );

  const stopCanvasInteraction = useCallback((event: React.SyntheticEvent) => {
    event.stopPropagation();
  }, []);

  return (
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions, jsx-a11y/no-noninteractive-element-interactions -- stop React Flow canvas from capturing panel input
    <div
      ref={panelRef}
      role="dialog"
      aria-label="Workflow JSON"
      aria-describedby={parseError ? "workflow-json-parse-error" : undefined}
      className={cn(
        "workflow-json-panel workflow-panel pointer-events-auto absolute z-[60] flex min-h-0 flex-1 flex-col shadow-none",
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
        className="flex shrink-0 cursor-grab items-center justify-between border-b border-border px-3 py-2 active:cursor-grabbing"
        onPointerDown={(e) => startDrag("move", e)}
      >
        <span className="flex items-center gap-2 text-xs font-medium text-foreground select-none">
          <i className="far fa-grip-dots-vertical text-[10px] text-muted-foreground" aria-hidden />
          Workflow JSON
        </span>
        <button
          type="button"
          className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-[var(--state-hover)] hover:text-foreground"
          aria-label="关闭 JSON 面板"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={onClose}
        >
          <i className="far fa-times text-xs" aria-hidden />
        </button>
      </div>

      {parseError ? (
        <div
          id="workflow-json-parse-error"
          className="mx-3 mb-2 shrink-0 rounded-lg border border-destructive/30 bg-destructive/10 px-2.5 py-1.5 text-[11px] leading-snug text-destructive"
          role="alert"
        >
          <i className="far fa-circle-exclamation mr-1.5" aria-hidden />
          {parseError}
        </div>
      ) : null}

      <div ref={editorWrapRef} className="min-h-0 flex-1 overflow-hidden">
        <CodeMirror
          value={value}
          height={`${editorHeight}px`}
          className="workflow-json-cm text-left"
          extensions={extensions}
          basicSetup={{
            lineNumbers: true,
            foldGutter: true,
            highlightActiveLine: true,
            highlightActiveLineGutter: true,
            bracketMatching: true,
            closeBrackets: true,
            autocompletion: false,
            indentOnInput: true,
            lintKeymap: true,
          }}
          onCreateEditor={(view) => {
            editorViewRef.current = view;
          }}
          onChange={(next) => {
            isDirtyRef.current = true;
            setValue(next);
            if (applyTimerRef.current) clearTimeout(applyTimerRef.current);
            applyTimerRef.current = setTimeout(() => {
              applyText(next);
            }, APPLY_DEBOUNCE_MS);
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
