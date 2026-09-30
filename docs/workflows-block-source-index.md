# 工作流块源码索引

## 用途

工作流画布步骤工具栏的“代码”入口会根据块分类生成 GitHub blob/tree URL，用于定位前端 schema、注册表和后端 handler。

运行时实现：

| 路径 | 用途 |
|---|---|
| `frontend/src/pages/Workflows/canvas/workflowBlockSourcePaths.ts` | 默认仓库、分支和分类路径映射 |
| `frontend/src/pages/Workflows/canvas/workflowBlockSource.ts` | 生成 blob/tree URL 和运行时索引 |
| `frontend/src/pages/Workflows/registry/registry.ts` | 块注册和 `sourcePath` |
| `frontend/src/pages/Workflows/registry/categories.ts` | 分类定义 |

## 仓库和分支配置

前端变量：

```env
VITE_WAVE_GITHUB_REPO=Ascend-Computing-Visual-Platform/WAVE-cloud
VITE_WAVE_GITHUB_BRANCH=dev
```

当前源码中的硬编码 fallback 仍为历史值：

```text
Ascend-Computing-Visual-Platform/WAVE-cloud
main
```

因此在组织仓库开发环境中必须通过 `.env.development` 或 `.env.local` 覆盖，否则“查看源码”会跳到旧仓库或错误分支。变量说明见 [configuration.md](configuration.md)。

后续建议把代码 fallback 改为当前组织仓库，并根据发布环境显式选择 `main` 或 `dev`。

## 分类到源码

| 分类 ID | 说明 | 默认文件 |
|---|---|---|
| `data_input` | 数据输入 | `frontend/src/pages/Workflows/blocks/data-input/index.ts` |
| `annotation` | 标注 | `frontend/src/pages/Workflows/blocks/annotation/index.ts` |
| `model` | 模型推理 | `frontend/src/pages/Workflows/blocks/legacy/model/schemas.ts` |
| `model_training` | 模型训练 | `frontend/src/pages/Workflows/blocks/model-training/index.ts` |
| `model_evaluation` | 模型评估 | `frontend/src/pages/Workflows/blocks/model-evaluation/index.ts` |
| `deployment` | 部署 | `frontend/src/pages/Workflows/blocks/deployment/index.ts` |
| `visualization` | 可视化 | `frontend/src/pages/Workflows/blocks/legacy/visualization/schemas.ts` |
| `flow_control` | 流程控制 | `frontend/src/pages/Workflows/blocks/flow-control/index.ts` |
| `transformation` | 图像变换 | `frontend/src/pages/Workflows/blocks/transformation/index.ts` |
| `data_storage` | 数据存储 | `frontend/src/pages/Workflows/blocks/index.ts` |
| `notifications` | 通知 | `frontend/src/pages/Workflows/blocks/index.ts` |
| `video` | 视频 | `frontend/src/pages/Workflows/blocks/legacy/model/schemas.ts` |
| `classical_cv` | 传统视觉 | `frontend/src/pages/Workflows/blocks/legacy/model/schemas.ts` |
| `advanced` | 高级能力 | `frontend/src/pages/Workflows/blocks/legacy/model/schemas.ts` |
| `industrial` | 工业能力 | `frontend/src/pages/Workflows/blocks/index.ts` |
| `custom` | 自定义 | `frontend/src/pages/Workflows/blocks/custom/index.ts` |

部分类型可由 `WORKFLOW_BLOCK_SOURCE_TYPE_OVERRIDES` 覆盖分类默认文件。

## 后端执行索引

| 区域 | 文件 | 当前边界 |
|---|---|---|
| 工作流运行 API | `backend/app/routers/workflow_runs.py` | 完整运行、单步调试和校验 |
| 步骤 handler | `backend/app/services/workflow_engine.py` | 当前大量 handler 返回模拟结果 |
| DSL API | `backend/app/routers/editor.py` | DSL -> PyTorch 仍为 stub |

“打开源码”和“handler 已注册”不代表该块已接入真实训练、推理或部署。项目级状态见 [project-progress.md](project-progress.md)。

## 画布 UI 索引

| 组件 | 文件 |
|---|---|
| 步骤节点 | `frontend/src/pages/Workflows/canvas/nodes/WorkflowStepNode.tsx` |
| 输出节点 | `frontend/src/pages/Workflows/canvas/nodes/WorkflowOutputNode.tsx` |
| 字段行 | `frontend/src/pages/Workflows/canvas/nodes/WorkflowStepFieldRow.tsx` |
| 步骤工具栏 | `frontend/src/pages/Workflows/canvas/nodes/WorkflowStepToolbar.tsx` |
| 步骤侧栏 | `frontend/src/pages/Workflows/canvas/nodes/WorkflowStepSidePanels.tsx` |
| 输出输入侧栏 | `frontend/src/pages/Workflows/canvas/nodes/WorkflowOutputInputsSidePanel.tsx` |
| 添加块面板 | `frontend/src/pages/Workflows/canvas/AddBlockPicker.tsx` |
| 连线边 | `frontend/src/pages/Workflows/canvas/edges/WorkflowEdge.tsx` |
| 端口绑定 | `frontend/src/pages/Workflows/canvas/workflowPortBinding.ts` |
| 块操作 | `frontend/src/pages/Workflows/canvas/useWorkflowCanvasBlockActions.ts` |

## 维护规则

1. 新增块时在对应分类注册，并确认 `resolveBlockSourcePath()` 可解析。
2. 新增分类时同时更新 `categories.ts` 和 `WORKFLOW_BLOCK_SOURCE_BY_CATEGORY`。
3. 块定义不在分类默认文件时，增加 type override。
4. 重命名/移动源码时同步更新本文和路径常量。
5. 开发启动时处理 `[workflow] blocks missing sourcePath` 警告。
6. 在 `dev`、`main` 或 fork 环境切换时，检查 `VITE_WAVE_GITHUB_REPO` 和 `VITE_WAVE_GITHUB_BRANCH`。
