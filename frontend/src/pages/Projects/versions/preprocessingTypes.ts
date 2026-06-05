/** 预处理步骤类型定义 */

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
  /** 描述文本 */
  description: string;
  /** 预览图片路径 */
  image: string;
  /** 是否为高级/付费功能 */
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
    description: "自动修正图片的 EXIF 方向信息，确保图片方向正确。",
    image: "/images/preprocessing/auto-orient.jpg",
    locked: false,
    defaultParams: {},
  },
  {
    type: "resize",
    label: "调整大小",
    icon: "fa-expand",
    description: "将图片缩放到指定尺寸，支持拉伸、填充、裁剪等策略。",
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
    description: "将彩色图片转换为灰度图，减少颜色通道数以加速训练。",
    image: "/images/preprocessing/grayscale.jpg",
    locked: false,
    defaultParams: {},
  },
  {
    type: "contrast",
    label: "自动对比度",
    icon: "fa-sun-bright",
    description: "自动调整图片对比度，增强特征可见性。",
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
    description: "从数据集中随机采样指定比例的图片，用于快速实验。",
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
    description: "将大图切割为多个小图块，提升小目标检测能力。",
    image: "/images/preprocessing/tile.jpg",
    locked: true,
    defaultParams: { tile_size: 512, overlap: 0.2 },
  },
  {
    type: "isolate",
    label: "目标隔离",
    icon: "fa-object-group",
    description: "裁剪出标注目标区域，去除背景干扰。",
    image: "/images/preprocessing/isolate.jpg",
    locked: true,
    defaultParams: { padding: 0.1 },
  },
  {
    type: "static-crop",
    label: "静态裁剪",
    icon: "fa-crop",
    description: "按固定区域裁剪图片，去除无关区域。",
    image: "/images/preprocessing/static-crop.jpg",
    locked: true,
    defaultParams: { x: 0, y: 0, width: 512, height: 512 },
  },
  {
    type: "dynamic-crop",
    label: "动态裁剪",
    icon: "fa-crop-simple",
    description: "根据标注自动裁剪有效区域，最大化利用图片空间。",
    image: "/images/preprocessing/dynamic-crop.jpg",
    locked: true,
    defaultParams: { padding: 0.05 },
  },
  {
    type: "remap",
    label: "修改类别",
    icon: "fa-tags",
    description: "重映射或合并标注类别，用于类别整理。",
    image: "/images/preprocessing/remap.jpg",
    locked: true,
    defaultParams: { mapping: {} },
  },
  {
    type: "filter-null",
    label: "过滤空标注",
    icon: "fa-filter",
    description: "移除没有标注的图片，确保数据集质量。",
    image: "/images/preprocessing/filter-null.jpg",
    locked: true,
    defaultParams: {},
  },
  {
    type: "filter-tags",
    label: "按标签过滤",
    icon: "fa-filter-list",
    description: "按标签过滤图片，只保留指定标签的图片。",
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
