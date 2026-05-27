export type ModelTask =
  | "Instance Segmentation"
  | "Text Prompting"
  | "Classification"
  | "Object Detection"
  | "OCR"
  | "Gaze Detection";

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
  "Instance Segmentation",
  "Text Prompting",
  "Classification",
  "Object Detection",
  "OCR",
  "Gaze Detection",
];

export const OPEN_SOURCE_MODELS: OpenSourceModel[] = [
  {
    id: "sam3",
    name: "SAM3",
    vendor: "Meta AI",
    task: "Instance Segmentation",
    description: "Segment Anything Model 3 — 零样本分割任意物体",
    icon: "fa-meta",
    iconBrand: true,
  },
  {
    id: "sam2",
    name: "SAM2",
    vendor: "Meta AI",
    task: "Instance Segmentation",
    description: "Segment Anything Model 2 — 框提示图像分割",
    icon: "fa-meta",
    iconBrand: true,
  },
  {
    id: "florence-2",
    name: "Florence-2",
    vendor: "Microsoft",
    task: "Text Prompting",
    description: "统一视觉基础模型，支持描述、检测与分割",
    icon: "fa-microsoft",
    iconBrand: true,
    variants: ["Base"],
  },
  {
    id: "clip",
    name: "CLIP",
    vendor: "OpenAI",
    task: "Classification",
    description: "基于自然语言的零样本分类与嵌入",
    icon: "fa-wand-magic-sparkles",
  },
  {
    id: "yolo-world",
    name: "YOLO-World",
    vendor: "Tencent AI Lab",
    task: "Object Detection",
    description: "实时开放词汇目标检测，支持文本提示",
    icon: "fa-wand-magic-sparkles",
    variants: ["Small"],
  },
  {
    id: "doctr",
    name: "DocTR",
    vendor: "Mindee",
    task: "OCR",
    description: "基于深度学习的文档文字识别",
    icon: "fa-wand-magic-sparkles",
  },
  {
    id: "easyocr",
    name: "EasyOCR",
    vendor: "JaidedAI",
    task: "OCR",
    description: "开箱即用 OCR，支持 80+ 语言",
    icon: "fa-wand-magic-sparkles",
  },
  {
    id: "gaze-detection",
    name: "Gaze Detection",
    vendor: "WAVE",
    task: "Gaze Detection",
    description: "检测人脸并估计视线方向",
    icon: "fa-wand-magic-sparkles",
  },
];

export const TASK_LABELS: Record<ModelTask | "all", string> = {
  all: "全部任务",
  "Instance Segmentation": "实例分割",
  "Text Prompting": "文本提示",
  Classification: "分类",
  "Object Detection": "目标检测",
  OCR: "OCR",
  "Gaze Detection": "视线检测",
};
