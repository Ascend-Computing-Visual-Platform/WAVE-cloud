/** 数据增强步骤类型定义 — 与后端 AugmentationMethodRegistry 一一对应 */

export type AugmentationStepType =
  // 图像级增强
  | "flip"
  | "rotate-90"
  | "crop"
  | "rotation"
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
    description:
      "随机水平、垂直或双向翻转整张图像，同步变换标注坐标。是最基础的几何增强，几乎适用于所有检测与分类任务，计算开销极低。当前版本可直接使用。",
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
    description:
      "随机将图像旋转 0°、90°、180° 或 270°，并相应调整标注框。适合目标朝向仅有正交变化的场景，如文档、PCB、货架陈列等。当前版本可直接使用。",
    image: "/images/augmentation/ninety.jpg",
    locked: false,
    group: "image",
    defaultParams: {},
  },
  {
    type: "crop",
    label: "裁剪",
    icon: "fa-crop",
    description:
      "随机裁剪图像的一部分，保留不低于设定面积比的有效区域，并裁剪框内标注。可模拟不同视距与局部观察，提升模型对目标局部特征的鲁棒性。当前版本可直接使用。",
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
    description:
      "在 ±指定角度范围内随机旋转图像，采用仿射变换并更新标注多边形/框。比 90° 旋转更灵活，适合目标可任意倾斜的场景；角度过大可能引入较多空白。当前版本可直接使用。",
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
    type: "grayscale",
    label: "灰度化",
    icon: "fa-circle-half-stroke",
    description:
      "以给定概率将彩色图转为灰度，训练时随机出现彩色与灰度样本。使模型不过度依赖颜色特征，对光照变化更稳健。当前版本可直接使用。",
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
    description:
      "在 HSV 空间随机偏移色调，模拟不同色温、白平衡与染色差异。适合颜色是重要特征但现场光照色温变化大的场景。当前版本可直接使用。",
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
    description:
      "随机提高或降低图像饱和度，模拟相机设置差异与材质反光。与色调、亮度增强配合可覆盖常见成像差异。当前版本可直接使用。",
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
    description:
      "随机调整整体亮度，模拟曝光不足或过曝。工业现场常见光照波动，该增强可显著降低误检率。当前版本可直接使用。",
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
    description:
      "模拟快门与 ISO 组合变化带来的曝光差异，效果类似亮度但曲线不同。适合户外、窗口边等动态范围较大的采集环境。当前版本可直接使用。",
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
    description:
      "随机应用高斯模糊，核大小不超过设定上限，模拟失焦或运动轻微模糊。可提升对图像清晰度变化的容忍度；核过大可能削弱细节特征。当前版本可直接使用。",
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
    description:
      "添加高斯噪声，标准差可配置，模拟传感器噪声与压缩 artifacts。对低照度、高 ISO 成像场景尤其有效。当前版本可直接使用。",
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
    description:
      "随机在图像上遮挡若干矩形区域（Cutout / Random Erasing），迫使模型利用上下文。对分类与检测均有正则化效果。需升级至专业版后可用。",
    image: "/images/augmentation/cutout.jpg",
    locked: true,
    group: "image",
    defaultParams: { count: 5, size: 0.1 },
  },
  {
    type: "mosaic",
    label: "马赛克",
    icon: "fa-grid-4",
    description:
      "将四张图像拼接为一张训练样本，并合并标注，源自 YOLO 系列常用技巧。可丰富小批量内的目标尺度与背景组合。需升级至专业版后可用。",
    image: "/images/augmentation/mosaic.jpg",
    locked: true,
    group: "image",
    defaultParams: {},
  },
  {
    type: "motion-blur",
    label: "运动模糊",
    icon: "fa-gauge-simple-fast",
    description:
      "沿随机方向应用运动模糊核，模拟传送带、手持拍摄等相对运动造成的拖影。比高斯模糊更贴近产线动态场景。需升级至专业版后可用。",
    image: "/images/augmentation/motion-blur.jpg",
    locked: true,
    group: "image",
    defaultParams: { kernel_size: 7 },
  },
  {
    type: "camera-gain",
    label: "相机增益",
    icon: "fa-camera-retro",
    description:
      "模拟增益（ISO）放大引入的泊松-高斯混合噪声，更贴近工业相机物理模型。适合与噪声增强互补使用。需升级至专业版后可用。",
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
    description:
      "仅对标注框内区域进行翻转，保持背景不变，适合固定背景上的目标检测。可精细控制增强范围。需升级至专业版后可用。",
    image: "/images/augmentation/bbflip.jpg",
    locked: true,
    group: "bbox",
    defaultParams: {},
  },
  {
    type: "bb-rotate-90",
    label: "90° 旋转",
    icon: "fa-rotate-right",
    description:
      "对每个标注框内图像独立做 90° 倍数旋转，背景区域保持原样。适合目标在固定视场中旋转的场景。需升级至专业版后可用。",
    image: "/images/augmentation/bbninety.jpg",
    locked: true,
    group: "bbox",
    defaultParams: {},
  },
  {
    type: "bb-crop",
    label: "裁剪",
    icon: "fa-crop",
    description:
      "在边界框区域内随机裁剪，保留框内主要目标，减少背景干扰。需升级至专业版后可用。",
    image: "/images/augmentation/bbcrop.jpg",
    locked: true,
    group: "bbox",
    defaultParams: {},
  },
  {
    type: "bb-rotation",
    label: "旋转",
    icon: "fa-sync",
    description:
      "对每个边界框内区域做小幅随机旋转，不影响框外背景。需升级至专业版后可用。",
    image: "/images/augmentation/bbrotate.jpg",
    locked: true,
    group: "bbox",
    defaultParams: {},
  },
  {
    type: "bb-brightness",
    label: "亮度",
    icon: "fa-sun",
    description:
      "仅调整边界框内区域的亮度，模拟目标自身反光变化而背景不变。需升级至专业版后可用。",
    image: "/images/augmentation/bbbrightness.jpg",
    locked: true,
    group: "bbox",
    defaultParams: {},
  },
  {
    type: "bb-exposure",
    label: "曝光",
    icon: "fa-camera",
    description:
      "仅对边界框内区域做曝光调整，适合固定光照背景下的目标曝光变化。需升级至专业版后可用。",
    image: "/images/augmentation/bbexposure.jpg",
    locked: true,
    group: "bbox",
    defaultParams: {},
  },
  {
    type: "bb-blur",
    label: "模糊",
    icon: "fa-eye-slash",
    description:
      "仅对边界框内区域施加模糊，模拟目标失焦而背景清晰的情况。需升级至专业版后可用。",
    image: "/images/augmentation/bbblur.jpg",
    locked: true,
    group: "bbox",
    defaultParams: {},
  },
  {
    type: "bb-noise",
    label: "噪声",
    icon: "fa-static",
    description:
      "仅向边界框内区域添加噪声，模拟目标区域传感器噪声而不影响背景。需升级至专业版后可用。",
    image: "/images/augmentation/bbnoise.jpg",
    locked: true,
    group: "bbox",
    defaultParams: {},
  },
  {
    type: "bb-motion-blur",
    label: "运动模糊",
    icon: "fa-gauge-simple-fast",
    description:
      "仅对边界框内区域施加运动模糊，适合目标移动而背景静止的场景。需升级至专业版后可用。",
    image: "/images/augmentation/bbmotion-blur.jpg",
    locked: true,
    group: "bbox",
    defaultParams: {},
  },
  {
    type: "bb-camera-gain",
    label: "相机增益",
    icon: "fa-camera-retro",
    description:
      "仅对边界框内区域模拟相机增益噪声，与全图 camera-gain 互补。需升级至专业版后可用。",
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
