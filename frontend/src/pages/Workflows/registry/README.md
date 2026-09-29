# Workflows 组件注册系统

Workflows 编辑器通过 **注册表（Registry）** 统一管理区块定义、步骤模式与自定义 UI 组件，便于扩展「数据输入 → 标注 → 训练 → 评估 → 部署」全流程。

## 目录结构

```
Workflows/
├── registry/           # 注册系统核心
│   ├── types.ts        # BlockDefinition、StepSchema 等类型
│   ├── categories.ts   # 分类配置（AddBlockPicker 段落）
│   └── registry.ts     # WorkflowRegistry 单例
├── blocks/             # 按领域拆分的区块模块
│   ├── data-input/
│   ├── annotation/
│   ├── model-training/
│   ├── model-evaluation/
│   ├── deployment/
│   ├── flow-control/
│   ├── transformation/
│   ├── legacy/         # 兼容的推理/可视化块（保留 DSL 命名空间）
│   └── index.ts        # initializeWorkflowBlocks()
└── canvas/             # 画布 UI（通过 registry 读取定义）
```

## 添加新区块（三步）

### 1. 注册区块条目

在对应模块的 `index.ts` 中调用 `workflowRegistry.registerBlock`：

```typescript
workflowRegistry.registerBlock({
  type: "wave/my_block@v1",
  key: "myBlock",
  category: "annotation",
  icon: "far fa-star",
  tags: ["popular"],
});
```

### 2. 注册步骤模式

```typescript
workflowRegistry.registerSchema("wave/my_block@v1", {
  stepName: "my_block",
  category: "My Block",
  icon: "far fa-star",
  fields: [
    { kind: "image_ref", name: "images", label: "Images", required: true },
    { kind: "text", name: "note", label: "Note" },
  ],
  outputs: [{ name: "result", label: "result", icon: "far fa-check" }],
  defaultInputs: { images: "$inputs.image", note: "" },
});
```

### 3. 添加 i18n

在 `i18n/locales/zh-CN/workflow-block-items.json` 的 `items` 下增加：

```json
"myBlock": {
  "label": "我的区块",
  "description": "区块说明。"
}
```

若为新分类，还需在 `workflows.json` 的 `blocks` 下增加分类标题，并在 `registry/categories.ts` 注册 `CategoryConfig`。

## 字段类型

| kind        | 说明                         |
|-------------|------------------------------|
| `image_ref` | 拖拽连接上游输出 / workflow 输入 |
| `model`     | 模型选择器                   |
| `select`    | 下拉选项                     |
| `text`      | 文本输入                     |
| `number`    | 数字输入                     |
| `custom`    | 自定义 React 字段组件        |

### 自定义字段组件

```typescript
// blocks/my-module/registerFieldComponents.ts
workflowRegistry.registerFieldComponent("my_field", MyFieldComponent);

// StepSchema 中引用
{ kind: "custom", name: "config", label: "Config", componentKey: "my_field" }
```

## 自定义节点组件（可选）

在 `StepSchema` 上设置 `customNodeComponent` 可完全替换默认 `WorkflowStepNode` 渲染：

```typescript
workflowRegistry.registerSchema("wave/special@v1", {
  // ...
  customNodeComponent: MyCustomStepNode,
});
```

## 端到端流程示例

推荐区块串联顺序：

1. **数据输入** — `wave/dataset_import@v1` 等
2. **标注** — `wave/bounding_box_annotation@v1` / `wave/auto_annotation@v1`
3. **训练** — `wave/training_config@v1` + `wave/data_augmentation@v1`
4. **评估** — `wave/accuracy_evaluation@v1` + `wave/confusion_matrix@v1`
5. **部署** — `wave/model_export@v1` + `wave/api_deploy@v1`

可在编辑器中通过 Add Block 选择器按分类添加并连线配置。

## API 参考

| 方法 | 说明 |
|------|------|
| `registerBlock(block)` | 注册单个区块 |
| `registerBlocks(blocks)` | 批量注册区块 |
| `registerSchema(type, schema)` | 注册步骤模式 |
| `registerCategory(config)` | 注册 AddBlockPicker 分类 |
| `registerFieldComponent(key, component)` | 注册自定义字段 UI |
| `getSchema(type, label)` | 获取步骤模式（含 fallback） |
| `buildBlockSections(translate)` | 生成带 i18n 的分类列表 |

模块加载时 `blocks/index.ts` 会自动调用 `initializeWorkflowBlocks()`，无需在页面中手动初始化。

## GitHub 源码索引

画布步骤工具栏「代码」打开该块 schema 的 blob 链接。路径由 `canvas/workflowBlockSourcePaths.ts` 维护，注册时 `registry.ts` 自动写入 `sourcePath`。详见仓库根目录 [docs/workflows-block-source-index.md](../../../../../docs/workflows-block-source-index.md)。
