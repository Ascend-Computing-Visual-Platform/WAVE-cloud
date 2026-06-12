# 工作流块源码索引（单仓 GitHub）

本仓库采用 **单仓 + 分类路径** 映射：画布步骤工具栏「代码」打开块 schema 文件。

配置（可选，见根目录 `.env.development`）：

- `VITE_WAVE_GITHUB_REPO` — 默认 `Vedaru/WAVE-cloud`
- `VITE_WAVE_GITHUB_BRANCH` — 默认 `main`

运行时索引实现：

- `frontend/src/pages/Workflows/canvas/workflowBlockSourcePaths.ts` — 分类 → 文件路径常量
- `frontend/src/pages/Workflows/canvas/workflowBlockSource.ts` — 生成 blob / tree URL、`buildWorkflowBlockSourceIndex()`
- `frontend/src/pages/Workflows/registry/registry.ts` — 注册块时自动写入 `sourcePath`

## 分类 → 源码文件

| 分类 ID | 说明 | 前端注册文件 |
|---------|------|----------------|
| `data_input` | 数据输入 | `frontend/src/pages/Workflows/blocks/data-input/index.ts` |
| `annotation` | 标注 | `frontend/src/pages/Workflows/blocks/annotation/index.ts` |
| `model` | 模型推理 | `frontend/src/pages/Workflows/blocks/legacy/model/schemas.ts` |
| `model_training` | 模型训练 | `frontend/src/pages/Workflows/blocks/model-training/index.ts` |
| `model_evaluation` | 模型评估 | `frontend/src/pages/Workflows/blocks/model-evaluation/index.ts` |
| `deployment` | 部署 | `frontend/src/pages/Workflows/blocks/deployment/index.ts` |
| `visualization` | 可视化 | `frontend/src/pages/Workflows/blocks/legacy/visualization/schemas.ts` |
| `flow_control` | 流程控制 | `frontend/src/pages/Workflows/blocks/flow-control/index.ts` |
| `transformation` | 图像变换 | `frontend/src/pages/Workflows/blocks/transformation/index.ts` |
| `custom` | 自定义 | `frontend/src/pages/Workflows/blocks/custom/index.ts` |

未单独注册块的分类（`data_storage`、`notifications`、`video` 等）暂指向 `blocks/index.ts` 或 `legacy/model/schemas.ts`，待补块后改路径。

## 后端执行

| 区域 | 文件 |
|------|------|
| 步骤 handler | `backend/app/services/workflow_engine.py` |

## 画布 UI

| 组件 | 文件 |
|------|------|
| 步骤节点 | `frontend/src/pages/Workflows/canvas/nodes/WorkflowStepNode.tsx` |
| 输出节点 | `frontend/src/pages/Workflows/canvas/nodes/WorkflowOutputNode.tsx` |
| 输出字段行 | `frontend/src/pages/Workflows/canvas/nodes/OutputFieldRow.tsx` |
| 字段行 / chip | `frontend/src/pages/Workflows/canvas/nodes/WorkflowStepFieldRow.tsx` |
| 步骤工具栏 | `frontend/src/pages/Workflows/canvas/nodes/WorkflowStepToolbar.tsx` |
| 步骤侧栏面板 | `frontend/src/pages/Workflows/canvas/nodes/WorkflowStepSidePanels.tsx` |
| 输出输入侧栏 | `frontend/src/pages/Workflows/canvas/nodes/WorkflowOutputInputsSidePanel.tsx` |
| 节点点击展开手势 | `frontend/src/pages/Workflows/canvas/useNodePointerGesture.ts` |
| 画布连线操作 | `frontend/src/pages/Workflows/canvas/workflowCanvasConnection.ts` |
| 画布连线交互 | `frontend/src/pages/Workflows/canvas/useWorkflowCanvasConnect.ts` |
| 画布块操作 | `frontend/src/pages/Workflows/canvas/useWorkflowCanvasBlockActions.ts` |
| 连线边组件 | `frontend/src/pages/Workflows/canvas/edges/WorkflowEdge.tsx` |
| 端口绑定 | `frontend/src/pages/Workflows/canvas/workflowPortBinding.ts` |
| 添加块面板 | `frontend/src/pages/Workflows/canvas/AddBlockPicker.tsx` |

## 维护约定

1. 新增 **WAVE 块**：在对应 `blocks/<category>/index.ts` 注册，无需改 `sourcePath`（按分类自动解析）。
2. 新增 **分类**：在 `registry/categories.ts`、`workflowBlockSourcePaths.ts` 各加一行。
3. 块定义在 **非默认文件**：在 `WORKFLOW_BLOCK_SOURCE_TYPE_OVERRIDES` 增加 `type → path`。
4. 开发模式启动时若控制台出现 `[workflow] blocks missing sourcePath`，按提示补映射。
