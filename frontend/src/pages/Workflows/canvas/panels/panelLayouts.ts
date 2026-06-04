import { loadStoredNumber, saveStoredNumber } from "@/lib/persistedState";

/* —— Run sidebar width —— */

const RUN_WIDTH_KEY = "wave-workflow-run-panel-width";

export const WORKFLOW_RUN_PANEL_DEFAULT_WIDTH = 420;
export const WORKFLOW_RUN_PANEL_MIN_WIDTH = 320;
export const WORKFLOW_RUN_PANEL_MAX_WIDTH = 640;

export function loadWorkflowRunPanelWidth(): number {
  return loadStoredNumber(
    RUN_WIDTH_KEY,
    WORKFLOW_RUN_PANEL_DEFAULT_WIDTH,
    WORKFLOW_RUN_PANEL_MIN_WIDTH,
    WORKFLOW_RUN_PANEL_MAX_WIDTH,
  );
}

export function saveWorkflowRunPanelWidth(width: number) {
  saveStoredNumber(RUN_WIDTH_KEY, width);
}

export function clampWorkflowRunPanelWidth(width: number, max: number): number {
  return Math.max(
    WORKFLOW_RUN_PANEL_MIN_WIDTH,
    Math.min(width, Math.min(WORKFLOW_RUN_PANEL_MAX_WIDTH, max)),
  );
}

/* —— JSON floating panel position —— */

const JSON_LAYOUT_KEY = "wave-workflow-json-panel-layout";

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
  try {
    const raw = localStorage.getItem(JSON_LAYOUT_KEY);
    if (!raw) return { ...WORKFLOW_JSON_PANEL_DEFAULT };
    const parsed = JSON.parse(raw) as Partial<WorkflowJsonPanelLayout>;
    if (
      typeof parsed.x === "number" &&
      typeof parsed.y === "number" &&
      typeof parsed.width === "number" &&
      typeof parsed.height === "number"
    ) {
      return {
        x: parsed.x,
        y: parsed.y,
        width: parsed.width,
        height: parsed.height,
      };
    }
  } catch {
    /* ignore */
  }
  return { ...WORKFLOW_JSON_PANEL_DEFAULT };
}

export function saveWorkflowJsonPanelLayout(layout: WorkflowJsonPanelLayout) {
  try {
    localStorage.setItem(JSON_LAYOUT_KEY, JSON.stringify(layout));
  } catch {
    /* ignore */
  }
}

/* —— 只读 JSON 检视悬浮窗（步骤 JSON / 测试结果等） —— */

const JSON_INSPECTOR_LAYOUT_KEY = "wave-workflow-json-inspector-layout";

export const WORKFLOW_JSON_INSPECTOR_DEFAULT: WorkflowJsonPanelLayout = {
  x: 24,
  y: 96,
  width: 440,
  height: 360,
};

export function loadWorkflowJsonInspectorLayout(): WorkflowJsonPanelLayout {
  try {
    const raw = localStorage.getItem(JSON_INSPECTOR_LAYOUT_KEY);
    if (!raw) return { ...WORKFLOW_JSON_INSPECTOR_DEFAULT };
    const parsed = JSON.parse(raw) as Partial<WorkflowJsonPanelLayout>;
    if (
      typeof parsed.x === "number" &&
      typeof parsed.y === "number" &&
      typeof parsed.width === "number" &&
      typeof parsed.height === "number"
    ) {
      return {
        x: parsed.x,
        y: parsed.y,
        width: parsed.width,
        height: parsed.height,
      };
    }
  } catch {
    /* ignore */
  }
  return { ...WORKFLOW_JSON_INSPECTOR_DEFAULT };
}

export function saveWorkflowJsonInspectorLayout(layout: WorkflowJsonPanelLayout) {
  try {
    localStorage.setItem(JSON_INSPECTOR_LAYOUT_KEY, JSON.stringify(layout));
  } catch {
    /* ignore */
  }
}
