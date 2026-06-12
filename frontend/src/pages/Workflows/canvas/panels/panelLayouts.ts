import { getApiStoredValueOr, setApiStoredValue, hydrateApiStoredValue } from "@/lib/apiStorage";

/* —— Run sidebar width —— */

const RUN_WIDTH_KEY = "workflow.runPanelWidth";

export const WORKFLOW_RUN_PANEL_DEFAULT_WIDTH = 420;
export const WORKFLOW_RUN_PANEL_MIN_WIDTH = 320;
export const WORKFLOW_RUN_PANEL_MAX_WIDTH = 640;

export function hydrateWorkflowPanelLayouts(): void {
  void hydrateApiStoredValue<number>(RUN_WIDTH_KEY);
  void hydrateApiStoredValue<WorkflowJsonPanelLayout>(JSON_LAYOUT_KEY);
  void hydrateApiStoredValue<WorkflowJsonPanelLayout>(JSON_INSPECTOR_LAYOUT_KEY);
}

export function loadWorkflowRunPanelWidth(): number {
  const value = getApiStoredValueOr<number>(RUN_WIDTH_KEY, WORKFLOW_RUN_PANEL_DEFAULT_WIDTH);
  return Math.max(
    WORKFLOW_RUN_PANEL_MIN_WIDTH,
    Math.min(value, WORKFLOW_RUN_PANEL_MAX_WIDTH),
  );
}

export function saveWorkflowRunPanelWidth(width: number) {
  setApiStoredValue(RUN_WIDTH_KEY, width);
}

export function clampWorkflowRunPanelWidth(width: number, max: number): number {
  return Math.max(
    WORKFLOW_RUN_PANEL_MIN_WIDTH,
    Math.min(width, Math.min(WORKFLOW_RUN_PANEL_MAX_WIDTH, max)),
  );
}

/* —— JSON floating panel position —— */

const JSON_LAYOUT_KEY = "workflow.jsonPanelLayout";

export type WorkflowJsonPanelLayout = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export const WORKFLOW_JSON_PANEL_DEFAULT: WorkflowJsonPanelLayout = {
  x: 16,
  y: 72,
  width: 400,
  height: 320,
};

const JSON_MIN_WIDTH = 280;
const JSON_MIN_HEIGHT = 180;
const JSON_MAX_WIDTH_RATIO = 0.92;
const JSON_MAX_HEIGHT_RATIO = 0.88;

function isValidLayout(value: unknown): value is WorkflowJsonPanelLayout {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.x === "number" &&
    typeof v.y === "number" &&
    typeof v.width === "number" &&
    typeof v.height === "number"
  );
}

export function clampWorkflowJsonPanelLayout(
  layout: WorkflowJsonPanelLayout,
  bounds: { width: number; height: number },
): WorkflowJsonPanelLayout {
  const maxW = Math.floor(bounds.width * JSON_MAX_WIDTH_RATIO);
  const maxH = Math.floor(bounds.height * JSON_MAX_HEIGHT_RATIO);
  return {
    x: Math.max(0, Math.min(layout.x, bounds.width - JSON_MIN_WIDTH)),
    y: Math.max(0, Math.min(layout.y, bounds.height - JSON_MIN_HEIGHT)),
    width: Math.max(JSON_MIN_WIDTH, Math.min(layout.width, maxW)),
    height: Math.max(JSON_MIN_HEIGHT, Math.min(layout.height, maxH)),
  };
}

export function loadWorkflowJsonPanelLayout(): WorkflowJsonPanelLayout {
  const cached = getApiStoredValueOr<WorkflowJsonPanelLayout | null>(JSON_LAYOUT_KEY, null);
  if (cached && isValidLayout(cached)) return cached;
  return { ...WORKFLOW_JSON_PANEL_DEFAULT };
}

export function saveWorkflowJsonPanelLayout(layout: WorkflowJsonPanelLayout) {
  setApiStoredValue(JSON_LAYOUT_KEY, layout);
}

/* —— 只读 JSON 检视悬浮窗（步骤 JSON / 测试结果等） —— */

const JSON_INSPECTOR_LAYOUT_KEY = "workflow.jsonInspectorLayout";

export const WORKFLOW_JSON_INSPECTOR_DEFAULT: WorkflowJsonPanelLayout = {
  x: 24,
  y: 96,
  width: 440,
  height: 360,
};

export function loadWorkflowJsonInspectorLayout(): WorkflowJsonPanelLayout {
  const cached = getApiStoredValueOr<WorkflowJsonPanelLayout | null>(JSON_INSPECTOR_LAYOUT_KEY, null);
  if (cached && isValidLayout(cached)) return cached;
  return { ...WORKFLOW_JSON_INSPECTOR_DEFAULT };
}

export function saveWorkflowJsonInspectorLayout(layout: WorkflowJsonPanelLayout) {
  setApiStoredValue(JSON_INSPECTOR_LAYOUT_KEY, layout);
}
