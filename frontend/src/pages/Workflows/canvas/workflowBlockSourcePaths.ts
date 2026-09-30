import type { BlockCategory } from "../registry/types";

/** 默认 GitHub 仓库（无 env 时） */
export const WAVE_GITHUB_DEFAULT_REPO = "Ascend-Computing-Visual-Platform/WAVE-cloud";
export const WAVE_GITHUB_DEFAULT_BRANCH = "main";

const BLOCKS_ROOT = "frontend/src/pages/Workflows/blocks";
const CANVAS_ROOT = "frontend/src/pages/Workflows/canvas";

/**
 * 单仓分类路径索引：每个 BlockCategory 的块定义注册文件。
 * 工具栏「代码」→ blob 到该文件（分类 tree URL 见 `getCategorySourceTreeUrl`）。
 */
export const WORKFLOW_BLOCK_SOURCE_BY_CATEGORY: Record<string, string> = {
  data_input: `${BLOCKS_ROOT}/data-input/index.ts`,
  annotation: `${BLOCKS_ROOT}/annotation/index.ts`,
  model: `${BLOCKS_ROOT}/legacy/model/schemas.ts`,
  model_training: `${BLOCKS_ROOT}/model-training/index.ts`,
  model_evaluation: `${BLOCKS_ROOT}/model-evaluation/index.ts`,
  deployment: `${BLOCKS_ROOT}/deployment/index.ts`,
  visualization: `${BLOCKS_ROOT}/legacy/visualization/schemas.ts`,
  flow_control: `${BLOCKS_ROOT}/flow-control/index.ts`,
  transformation: `${BLOCKS_ROOT}/transformation/index.ts`,
  data_storage: `${BLOCKS_ROOT}/index.ts`,
  notifications: `${BLOCKS_ROOT}/index.ts`,
  video: `${BLOCKS_ROOT}/legacy/model/schemas.ts`,
  classical_cv: `${BLOCKS_ROOT}/legacy/model/schemas.ts`,
  advanced: `${BLOCKS_ROOT}/legacy/model/schemas.ts`,
  industrial: `${BLOCKS_ROOT}/index.ts`,
  custom: `${BLOCKS_ROOT}/custom/index.ts`,
};

/** 后端步骤 handler（WAVE 自研块执行逻辑） */
export const WORKFLOW_BACKEND_HANDLER_SOURCE =
  "backend/app/services/workflow_engine.py";

/** 注册表与画布 UI 源码（排查交互时用） */
export const WORKFLOW_CANVAS_SOURCE_INDEX = {
  stepNode: `${CANVAS_ROOT}/nodes/WorkflowStepNode.tsx`,
  stepFieldRow: `${CANVAS_ROOT}/nodes/WorkflowStepFieldRow.tsx`,
  stepToolbar: `${CANVAS_ROOT}/nodes/WorkflowStepToolbar.tsx`,
  stepSidePanels: `${CANVAS_ROOT}/nodes/WorkflowStepSidePanels.tsx`,
  addBlockPicker: `${CANVAS_ROOT}/AddBlockPicker.tsx`,
  portBinding: `${CANVAS_ROOT}/workflowPortBinding.ts`,
  bindableFields: `${CANVAS_ROOT}/workflowBindableFields.ts`,
  blockSourceIndex: `${CANVAS_ROOT}/workflowBlockSource.ts`,
  registry: "frontend/src/pages/Workflows/registry/registry.ts",
  categories: "frontend/src/pages/Workflows/registry/categories.ts",
  blocksBootstrap: `${BLOCKS_ROOT}/index.ts`,
} as const;

export const WORKFLOW_REGISTRY_SOURCE_INDEX = {
  readme: "frontend/src/pages/Workflows/registry/README.md",
  sourceDoc: "docs/workflows-block-source-index.md",
} as const;

/** 少数块定义在其它文件（覆盖 category 默认路径） */
export const WORKFLOW_BLOCK_SOURCE_TYPE_OVERRIDES: Record<
  string,
  { path: string; line?: number }
> = {
  "roboflow_core/object_detection@v1": {
    path: `${BLOCKS_ROOT}/flow-control/index.ts`,
  },
  "roboflow_core/filter@v1": {
    path: `${BLOCKS_ROOT}/flow-control/index.ts`,
  },
};

export function resolveBlockSourcePath(
  block: { type: string; category: BlockCategory; sourcePath?: string },
): string | undefined {
  if (block.sourcePath) return block.sourcePath;
  const override = WORKFLOW_BLOCK_SOURCE_TYPE_OVERRIDES[block.type];
  if (override) return override.path;
  return WORKFLOW_BLOCK_SOURCE_BY_CATEGORY[block.category];
}

export function resolveBlockSourceLine(type: string): number | undefined {
  return WORKFLOW_BLOCK_SOURCE_TYPE_OVERRIDES[type]?.line;
}
