/** 数据增强步骤类型定义 */

export type AugmentationStepType =
  // 图像级增强
  | "flip"
  | "rotate-90"
  | "crop"
  | "rotation"
  | "shear"
  | "grayscale"
  | "hue"
  | "saturation"
  | "brightness"
  | "exposure"
  | "blur"
  | "noise"
  | "cutout"
  | "mosaic"
  | "motion-blur"
  | "camera-gain"
  // 边界框级增强
  | "bb-flip"
  | "bb-rotate-90"
  | "bb-crop"
  | "bb-rotation"
  | "bb-shear"
  | "bb-brightness"
  | "bb-exposure"
  | "bb-blur"
  | "bb-noise"
  | "bb-motion-blur"
  | "bb-camera-gain";

export interface AugmentationStepConfig {
  type: AugmentationStepType;
  label: string;
  icon: string;
  description: string;
  image: string;
  locked: boolean;
  /** 分组: image | bbox */
  group: "image" | "bbox";
  defaultParams: Record<string, unknown>;
  params?: AugmentationParam[];
}

export interface AugmentationParam {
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

export interface AugmentationStep {
  id: string;
  type: AugmentationStepType;
  params: Record<string, unknown>;
}

export const AUGMENTATION_STEPS: AugmentationStepConfig[] = [
  // ---- 图像级增强 ----
  {
    type: "flip",
    label: "翻转",
    icon: "fa-arrows-left-right",
    description: "随机水平或垂直翻转图像。",
    image: "/images/augmentation/flip.jpg",
    locked: false,
    group: "image",
    defaultParams: { direction: "horizontal" },
    params: [
      {
        key: "direction",
        label: "方向",
        type: "select",
        default: "horizontal",
        options: [
          { label: "水平翻转", value: "horizontal" },
          { label: "垂直翻转", value: "vertical" },
          { label: "水平+垂直", value: "both" },
        ],
      },
    ],
  },
  {
    type: "rotate-90",
    label: "90° 旋转",
    icon: "fa-rotate-right",
    description: "随机旋转 90° 的倍数。",
    image: "/images/augmentation/ninety.jpg",
    locked: false,
    group: "image",
    defaultParams: {},
  },
  {
    type: "crop",
    label: "裁剪",
    icon: "fa-crop",
    description: "随机裁剪图像的一部分。",
    image: "/images/augmentation/crop.jpg",
    locked: false,
    group: "image",
    defaultParams: { min_area: 0.5 },
    params: [
      {
        key: "min_area",
        label: "最小面积比",
        type: "number",
        default: 0.5,
        min: 0.1,
        max: 1.0,
        step: 0.1,
      },
    ],
  },
  {
    type: "rotation",
    label: "旋转",
    icon: "fa-sync",
    description: "在指定角度范围内随机旋转。",
    image: "/images/augmentation/rotate.jpg",
    locked: false,
    group: "image",
    defaultParams: { degrees: 15 },
    params: [
      {
        key: "degrees",
        label: "最大角度",
        type: "number",
        default: 15,
        min: 1,
        max: 180,
        step: 5,
        unit: "°",
      },
    ],
  },
  {
    type: "shear",
    label: "剪切",
    icon: "fa-expand",
    description: "随机剪切变换。",
    image: "/images/augmentation/shear.jpg",
    locked: false,
    group: "image",
    defaultParams: { degrees: 10 },
    params: [
      {
        key: "degrees",
        label: "最大角度",
        type: "number",
        default: 10,
        min: 1,
        max: 45,
        step: 1,
        unit: "°",
      },
    ],
  },
  {
    type: "grayscale",
    label: "灰度化",
    icon: "fa-circle-half-stroke",
    description: "随机将图像转为灰度。",
    image: "/images/augmentation/rgrayscale.jpg",
    locked: false,
    group: "image",
    defaultParams: { probability: 0.5 },
    params: [
      {
        key: "probability",
        label: "概率",
        type: "number",
        default: 0.5,
        min: 0.1,
        max: 1.0,
        step: 0.1,
      },
    ],
  },
  {
    type: "hue",
    label: "色调",
    icon: "fa-palette",
    description: "随机调整图像色调。",
    image: "/images/augmentation/hue.jpg",
    locked: false,
    group: "image",
    defaultParams: { range: 20 },
    params: [
      {
        key: "range",
        label: "偏移范围",
        type: "number",
        default: 20,
        min: 1,
        max: 90,
        step: 5,
        unit: "°",
      },
    ],
  },
  {
    type: "saturation",
    label: "饱和度",
    icon: "fa-droplet",
    description: "随机调整图像饱和度。",
    image: "/images/augmentation/saturation.jpg",
    locked: false,
    group: "image",
    defaultParams: { range: 0.3 },
    params: [
      {
        key: "range",
        label: "偏移范围",
        type: "number",
        default: 0.3,
        min: 0.05,
        max: 1.0,
        step: 0.05,
      },
    ],
  },
  {
    type: "brightness",
    label: "亮度",
    icon: "fa-sun",
    description: "随机调整图像亮度。",
    image: "/images/augmentation/brightness.jpg",
    locked: false,
    group: "image",
    defaultParams: { range: 0.2 },
    params: [
      {
        key: "range",
        label: "偏移范围",
        type: "number",
        default: 0.2,
        min: 0.05,
        max: 1.0,
        step: 0.05,
      },
    ],
  },
  {
    type: "exposure",
    label: "曝光",
    icon: "fa-camera",
    description: "随机调整图像曝光。",
    image: "/images/augmentation/exposure.jpg",
    locked: false,
    group: "image",
    defaultParams: { range: 0.2 },
    params: [
      {
        key: "range",
        label: "偏移范围",
        type: "number",
        default: 0.2,
        min: 0.05,
        max: 1.0,
        step: 0.05,
      },
    ],
  },
  {
    type: "blur",
    label: "模糊",
    icon: "fa-eye-slash",
    description: "随机应用高斯模糊。",
    image: "/images/augmentation/blur.jpg",
    locked: false,
    group: "image",
    defaultParams: { max_kernel: 5 },
    params: [
      {
        key: "max_kernel",
        label: "最大核大小",
        type: "number",
        default: 5,
        min: 3,
        max: 15,
        step: 2,
        unit: "px",
      },
    ],
  },
  {
    type: "noise",
    label: "噪声",
    icon: "fa-static",
    description: "随机添加高斯噪声。",
    image: "/images/augmentation/noise.jpg",
    locked: false,
    group: "image",
    defaultParams: { std: 25 },
    params: [
      {
        key: "std",
        label: "标准差",
        type: "number",
        default: 25,
        min: 5,
        max: 100,
        step: 5,
      },
    ],
  },
  {
    type: "cutout",
    label: "遮挡",
    icon: "fa-eraser",
    description: "随机遮挡图像区域，提升模型鲁棒性。",
    image: "/images/augmentation/cutout.jpg",
    locked: true,
    group: "image",
    defaultParams: { count: 5, size: 0.1 },
  },
  {
    type: "mosaic",
    label: "马赛克",
    icon: "fa-grid-4",
    description: "将 4 张图像拼接为马赛克增强。",
    image: "/images/augmentation/mosaic.jpg",
    locked: true,
    group: "image",
    defaultParams: {},
  },
  {
    type: "motion-blur",
    label: "运动模糊",
    icon: "fa-gauge-simple-fast",
    description: "模拟运动造成的模糊效果。",
    image: "/images/augmentation/motion-blur.jpg",
    locked: true,
    group: "image",
    defaultParams: { kernel_size: 7 },
  },
  {
    type: "camera-gain",
    label: "相机增益",
    icon: "fa-camera-retro",
    description: "模拟相机增益噪声。",
    image: "/images/augmentation/camera-gain.jpg",
    locked: true,
    group: "image",
    defaultParams: { gain: 0.5 },
  },
  // ---- 边界框级增强 ----
  {
    type: "bb-flip",
    label: "翻转",
    icon: "fa-arrows-left-right",
    description: "在边界框级别随机翻转。",
    image: "/images/augmentation/bbflip.jpg",
    locked: true,
    group: "bbox",
    defaultParams: {},
  },
  {
    type: "bb-rotate-90",
    label: "90° 旋转",
    icon: "fa-rotate-right",
    description: "在边界框级别随机旋转 90°。",
    image: "/images/augmentation/bbninety.jpg",
    locked: true,
    group: "bbox",
    defaultParams: {},
  },
  {
    type: "bb-crop",
    label: "裁剪",
    icon: "fa-crop",
    description: "在边界框级别随机裁剪。",
    image: "/images/augmentation/bbcrop.jpg",
    locked: true,
    group: "bbox",
    defaultParams: {},
  },
  {
    type: "bb-rotation",
    label: "旋转",
    icon: "fa-sync",
    description: "在边界框级别随机旋转。",
    image: "/images/augmentation/bbrotate.jpg",
    locked: true,
    group: "bbox",
    defaultParams: {},
  },
  {
    type: "bb-shear",
    label: "剪切",
    icon: "fa-expand",
    description: "在边界框级别随机剪切。",
    image: "/images/augmentation/bbshear.jpg",
    locked: true,
    group: "bbox",
    defaultParams: {},
  },
  {
    type: "bb-brightness",
    label: "亮度",
    icon: "fa-sun",
    description: "在边界框级别随机调整亮度。",
    image: "/images/augmentation/bbbrightness.jpg",
    locked: true,
    group: "bbox",
    defaultParams: {},
  },
  {
    type: "bb-exposure",
    label: "曝光",
    icon: "fa-camera",
    description: "在边界框级别随机调整曝光。",
    image: "/images/augmentation/bbexposure.jpg",
    locked: true,
    group: "bbox",
    defaultParams: {},
  },
  {
    type: "bb-blur",
    label: "模糊",
    icon: "fa-eye-slash",
    description: "在边界框级别随机模糊。",
    image: "/images/augmentation/bbblur.jpg",
    locked: true,
    group: "bbox",
    defaultParams: {},
  },
  {
    type: "bb-noise",
    label: "噪声",
    icon: "fa-static",
    description: "在边界框级别随机添加噪声。",
    image: "/images/augmentation/bbnoise.jpg",
    locked: true,
    group: "bbox",
    defaultParams: {},
  },
  {
    type: "bb-motion-blur",
    label: "运动模糊",
    icon: "fa-gauge-simple-fast",
    description: "在边界框级别模拟运动模糊。",
    image: "/images/augmentation/bbmotion-blur.jpg",
    locked: true,
    group: "bbox",
    defaultParams: {},
  },
  {
    type: "bb-camera-gain",
    label: "相机增益",
    icon: "fa-camera-retro",
    description: "在边界框级别模拟相机增益。",
    image: "/images/augmentation/bbcamera-gain.jpg",
    locked: true,
    group: "bbox",
    defaultParams: {},
  },
];

/** 根据类型获取增强步骤配置 */
export function getAugmentationConfig(
  type: AugmentationStepType,
): AugmentationStepConfig | undefined {
  return AUGMENTATION_STEPS.find((s) => s.type === type);
}

/** 生成唯一步骤 ID */
let _augIdCounter = 0;
export function newAugStepId(): string {
  return `aug_${Date.now()}_${++_augIdCounter}`;
}

/** 将前端步骤转换为 API 提交格式 */
export function augStepsToApiPayload(
  steps: AugmentationStep[],
): Record<string, unknown>[] {
  return steps.map((s) => ({ type: s.type, ...s.params }));
}

/** 生成增强步骤摘要文本（版本向导折叠态展示） */
export function augSummaryText(step: AugmentationStep): string {
  const config = getAugmentationConfig(step.type);
  if (!config) return "已添加";
  switch (step.type) {
    case "flip": {
      const dir = (step.params.direction as string) ?? "horizontal";
      return dir === "horizontal" ? "水平翻转" : dir === "vertical" ? "垂直翻转" : "水平+垂直";
    }
    case "rotate-90":
      return "90° 随机旋转";
    case "crop": {
      const minArea = (step.params.min_area as number) ?? 0.5;
      return `最小面积 ${(minArea * 100).toFixed(0)}%`;
    }
    case "rotation": {
      const deg = (step.params.degrees as number) ?? 15;
      return `±${deg}°`;
    }
    case "shear": {
      const deg = (step.params.degrees as number) ?? 10;
      return `±${deg}°`;
    }
    case "grayscale": {
      const prob = (step.params.probability as number) ?? 0.5;
      return `概率 ${(prob * 100).toFixed(0)}%`;
    }
    case "hue": {
      const range = (step.params.range as number) ?? 20;
      return `±${range}°`;
    }
    case "saturation":
    case "brightness":
    case "exposure": {
      const range = (step.params.range as number) ?? 0.2;
      return `±${(range * 100).toFixed(0)}%`;
    }
    case "blur": {
      const kernel = (step.params.max_kernel as number) ?? 5;
      return `最大核 ${kernel}px`;
    }
    case "noise": {
      const std = (step.params.std as number) ?? 25;
      return `标准差 ${std}`;
    }
    default:
      return "已添加";
  }
}
