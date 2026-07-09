/** 预处理步骤类型定义 — 与后端 PreprocessingMethodRegistry 一一对应 */

export type PreprocessingStepType =
  | "auto-orient"
  | "resize"
  | "grayscale"
  | "contrast"
  | "random-sample"
  | "tile"
  | "isolate"
  | "static-crop"
  | "dynamic-crop"
  | "remap"
  | "filter-null"
  | "filter-tags";

export interface PreprocessingStepConfig {
  type: PreprocessingStepType;
  /** 显示名称 */
  label: string;
  /** 图标 class (FontAwesome) */
  icon: string;
  /** 详细介绍（用途、适用场景、可用性） */
  description: string;
  /** 预览图片路径 */
  image: string;
  /** 是否为高级/付费功能（true = 需升级后可用） */
  locked: boolean;
  /** 默认参数 */
  defaultParams: Record<string, unknown>;
  /** 可配置参数列表 */
  params?: PreprocessingParam[];
}

export interface PreprocessingParam {
  key: string;
  label: string;
  type: "number" | "select" | "boolean";
  default: unknown;
  options?: { label: string; value: unknown }[];
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
}

/** 用户选择的预处理步骤实例 */
export interface PreprocessingStep {
  id: string;
  type: PreprocessingStepType;
  params: Record<string, unknown>;
}

/** 所有可用的预处理步骤配置 */
export const PREPROCESSING_STEPS: PreprocessingStepConfig[] = [
  {
    type: "auto-orient",
    label: "自动定向",
    icon: "fa-compass",
    description:
      "读取 EXIF 方向标签并自动旋转图片，使目标以正确朝向呈现。适用于手机或相机拍摄、方向不一致的数据集，可避免模型学习到错误的朝向关联。当前版本可直接使用。",
    image: "/images/preprocessing/auto-orient.jpg",
    locked: false,
    defaultParams: {},
  },
  {
    type: "resize",
    label: "调整大小",
    icon: "fa-expand",
    description:
      "将图片统一缩放到指定宽高，支持拉伸、等比填充与居中裁剪三种策略。统一输入尺寸可稳定 batch 训练并控制显存占用，是训练前的常用步骤。当前版本可直接使用。",
    image: "/images/preprocessing/resize.jpg",
    locked: false,
    defaultParams: { width: 512, height: 512, strategy: "stretch" },
    params: [
      {
        key: "width",
        label: "宽度",
        type: "number",
        default: 512,
        min: 32,
        max: 4096,
        step: 32,
        unit: "px",
      },
      {
        key: "height",
        label: "高度",
        type: "number",
        default: 512,
        min: 32,
        max: 4096,
        step: 32,
        unit: "px",
      },
      {
        key: "strategy",
        label: "缩放策略",
        type: "select",
        default: "stretch",
        options: [
          { label: "拉伸", value: "stretch" },
          { label: "填充 (保持比例)", value: "fit" },
          { label: "裁剪 (填满区域)", value: "fill" },
        ],
      },
    ],
  },
  {
    type: "grayscale",
    label: "灰度化",
    icon: "fa-circle-half-stroke",
    description:
      "将 RGB 彩色图转换为灰度后再转回三通道，使模型仅关注亮度与纹理信息。适合工业检测、文档识别等颜色干扰较少的场景，可略微加速训练。当前版本可直接使用。",
    image: "/images/preprocessing/grayscale.jpg",
    locked: false,
    defaultParams: {},
  },
  {
    type: "contrast",
    label: "自动对比度",
    icon: "fa-sun-bright",
    description:
      "通过 CLAHE 自适应对比度或全局直方图均衡化增强图像明暗层次。对光照不均、对比度偏低的工业现场图像尤为有效，有助于突出缺陷与边缘。当前版本可直接使用。",
    image: "/images/preprocessing/contrast.jpg",
    locked: false,
    defaultParams: { method: "clahe", clip_limit: 2.0 },
    params: [
      {
        key: "method",
        label: "方法",
        type: "select",
        default: "clahe",
        options: [
          { label: "CLAHE (自适应)", value: "clahe" },
          { label: "直方图均衡化", value: "histeq" },
        ],
      },
      {
        key: "clip_limit",
        label: "裁剪限制",
        type: "number",
        default: 2.0,
        min: 1.0,
        max: 8.0,
        step: 0.5,
      },
    ],
  },
  {
    type: "random-sample",
    label: "随机采样",
    icon: "fa-shuffle",
    description:
      "从数据集中按指定比例随机抽取子集，用于快速验证流程或缩小实验规模。采样在数据集拆分之前执行，可显著缩短迭代周期；比例建议不低于 10%。当前版本可直接使用。",
    image: "/images/preprocessing/random-sample.jpg",
    locked: false,
    defaultParams: { ratio: 0.5 },
    params: [
      {
        key: "ratio",
        label: "采样比例",
        type: "number",
        default: 0.5,
        min: 0.1,
        max: 1.0,
        step: 0.1,
      },
    ],
  },
  {
    type: "tile",
    label: "切片",
    icon: "fa-grid",
    description:
      "将高分辨率大图按固定尺寸与重叠率切分为多个小块，分别参与训练。适合卫星遥感、显微成像等小目标密集场景，可显著提升小目标召回率。需升级至专业版后可用。",
    image: "/images/preprocessing/tile.jpg",
    locked: true,
    defaultParams: { tile_size: 512, overlap: 0.2 },
  },
  {
    type: "isolate",
    label: "目标隔离",
    icon: "fa-object-group",
    description:
      "根据标注框裁剪出目标区域并保留一定 padding，去除大量背景噪声。适合分类任务或目标尺寸差异极大的检测场景，使模型聚焦目标本身。需升级至专业版后可用。",
    image: "/images/preprocessing/isolate.jpg",
    locked: true,
    defaultParams: { padding: 0.1 },
  },
  {
    type: "static-crop",
    label: "静态裁剪",
    icon: "fa-crop",
    description:
      "按固定的 (x, y, width, height) 区域裁剪所有图片，去除固定位置的无关区域。适用于固定机位、ROI 明确的产线视觉场景。需升级至专业版后可用。",
    image: "/images/preprocessing/static-crop.jpg",
    locked: true,
    defaultParams: { x: 0, y: 0, width: 512, height: 512 },
  },
  {
    type: "dynamic-crop",
    label: "动态裁剪",
    icon: "fa-crop-simple",
    description:
      "根据每张图片的标注并集自动计算最小外接区域并裁剪，最大化有效像素利用率。相比静态裁剪更灵活，适合目标位置变化较大的数据集。需升级至专业版后可用。",
    image: "/images/preprocessing/dynamic-crop.jpg",
    locked: true,
    defaultParams: { padding: 0.05 },
  },
  {
    type: "remap",
    label: "修改类别",
    icon: "fa-tags",
    description:
      "按映射表合并、拆分或重命名标注类别，便于统一标签体系或减少类别数量。在导出训练集前执行，不会影响原始标注数据。需升级至专业版后可用。",
    image: "/images/preprocessing/remap.jpg",
    locked: true,
    defaultParams: { mapping: {} },
  },
  {
    type: "filter-null",
    label: "过滤空标注",
    icon: "fa-filter",
    description:
      "移除没有任何标注框或标注为空字符串的图片，保证训练集每条样本均有有效标签。对检测与分割任务尤为重要，可避免空样本拉低训练效率。需升级至专业版后可用。",
    image: "/images/preprocessing/filter-null.jpg",
    locked: true,
    defaultParams: {},
  },
  {
    type: "filter-tags",
    label: "按标签过滤",
    icon: "fa-filter-list",
    description:
      "按图片元数据标签进行包含或排除过滤，只保留符合业务条件的样本。适合多产线、多批次混合数据集的场景化训练。需升级至专业版后可用。",
    image: "/images/preprocessing/filter-tags.jpg",
    locked: true,
    defaultParams: { tags: [], mode: "include" },
  },
];

/** 根据类型获取预处理步骤配置 */
export function getPreprocessingConfig(
  type: PreprocessingStepType,
): PreprocessingStepConfig | undefined {
  return PREPROCESSING_STEPS.find((s) => s.type === type);
}

/** 生成唯一步骤 ID */
let _stepIdCounter = 0;
export function newStepId(): string {
  return `pp_${Date.now()}_${++_stepIdCounter}`;
}

/** 将前端步骤转换为 API 提交格式 */
export function stepsToApiPayload(
  steps: PreprocessingStep[],
): Record<string, unknown>[] {
  return steps.map((s) => ({ type: s.type, ...s.params }));
}

/** 生成预处理步骤摘要文本（版本向导折叠态展示） */
export function preprocessingSummary(step: PreprocessingStep): string {
  const config = getPreprocessingConfig(step.type);
  if (!config) return "";
  switch (step.type) {
    case "auto-orient":
      return "已应用";
    case "resize": {
      const w = (step.params.width as number) ?? 512;
      const h = (step.params.height as number) ?? 512;
      const strategy = (step.params.strategy as string) ?? "stretch";
      const strategyLabel =
        strategy === "stretch" ? "拉伸" : strategy === "fit" ? "填充" : "裁剪";
      return `${strategyLabel}至 ${w}×${h}`;
    }
    case "grayscale":
      return "已应用";
    case "contrast": {
      const method = (step.params.method as string) ?? "clahe";
      return method === "clahe" ? "CLAHE 自适应" : "直方图均衡化";
    }
    case "random-sample": {
      const ratio = (step.params.ratio as number) ?? 0.5;
      return `采样 ${(ratio * 100).toFixed(0)}%`;
    }
    default:
      return config.description;
  }
}
