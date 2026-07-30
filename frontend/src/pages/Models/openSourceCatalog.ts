export type ModelTask =
  | "Classification"
  | "Object Detection"
  | "Object Tracking"
  | "Semantic Segmentation";

export type OpenSourceModel = {
  id: string;
  name: string;
  vendor: string;
  task: ModelTask;
  description: string;
  icon: string;
  iconBrand?: boolean;
  variants?: string[];
};

export const MODEL_TASKS: Array<ModelTask | "all"> = [
  "all",
  "Classification",
  "Object Detection",
  "Object Tracking",
  "Semantic Segmentation",
];

export const OPEN_SOURCE_MODELS: OpenSourceModel[] = [
  {
    id: "alexnet",
    name: "Alexnet",
    vendor: "University of Toronto",
    task: "Classification",
    description: "经典卷积神经网络，ImageNet 先驱架构",
    icon: "fa-wand-magic-sparkles",
  },
  {
    id: "resnet50",
    name: "Resnet50",
    vendor: "Microsoft Research",
    task: "Classification",
    description: "50 层残差网络，跨时代的深度模型",
    icon: "fa-wand-magic-sparkles",
  },
  {
    id: "yolov8",
    name: "Yolov8",
    vendor: "Ultralytics",
    task: "Object Detection",
    description: "实时目标检测与实例分割一体模型",
    icon: "fa-wand-magic-sparkles",
    variants: ["Nano", "Small", "Medium", "Large", "XLarge"],
  },
  {
    id: "yolo26",
    name: "Yolo26",
    vendor: "Ultralytics",
    task: "Object Detection",
    description: "下一代 YOLO，端到端实时检测架构",
    icon: "fa-wand-magic-sparkles",
    variants: ["Nano", "Small", "Medium", "Large"],
  },
  {
    id: "siamfcpp",
    name: "SiamFC++",
    vendor: "CASIA",
    task: "Object Tracking",
    description: "孪生网络跟踪器，高精度实时单目标跟踪",
    icon: "fa-wand-magic-sparkles",
  },
  {
    id: "bytetrack",
    name: "ByteTrack",
    vendor: "Huazhong Univ.",
    task: "Object Tracking",
    description: "多目标跟踪算法，低分检测框关联",
    icon: "fa-wand-magic-sparkles",
  },
  {
    id: "unet",
    name: "UNET",
    vendor: "Univ. of Freiburg",
    task: "Semantic Segmentation",
    description: "生物医学分割经典模型，编码器-解码器架构",
    icon: "fa-wand-magic-sparkles",
  },
  {
    id: "unetpp",
    name: "UNET++",
    vendor: "ASU",
    task: "Semantic Segmentation",
    description: "嵌套密集跳跃连接，提升分割精度",
    icon: "fa-wand-magic-sparkles",
  },
];

export const TASK_LABELS: Record<ModelTask | "all", string> = {
  all: "全部任务",
  Classification: "分类",
  "Object Detection": "目标检测",
  "Object Tracking": "目标跟踪",
  "Semantic Segmentation": "语义分割",
};

export function marketModelCheckpoint(
  model: OpenSourceModel,
  variant: string,
): string | null {
  const suffixByVariant: Record<string, string> = {
    Nano: "n",
    Small: "s",
    Medium: "m",
    Large: "l",
    XLarge: "x",
  };
  const suffix = suffixByVariant[variant];
  if (!suffix) return null;
  if (model.id === "yolov8") return `yolov8${suffix}.pt`;
  if (model.id === "yolo26") return `yolo26${suffix}.pt`;
  return null;
}
