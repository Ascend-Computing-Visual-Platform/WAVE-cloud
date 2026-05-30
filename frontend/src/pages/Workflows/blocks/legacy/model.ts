import { workflowRegistry } from "../../registry";
import type { BlockDefinition, StepSchema } from "../../registry/types";
import {
  MODEL_OUTPUTS,
  modelInferenceSchema,
} from "../shared/schemas";

const MODEL_BLOCKS: BlockDefinition[] = [
  { type: "roboflow_core/object_detection@v1", key: "objectDetection", category: "model", tags: ["popular"] },
  { type: "roboflow_core/roboflow_object_detection_model@v2", key: "objectDetectionModel", category: "model", tags: ["popular"] },
  { type: "roboflow_core/instance_segmentation@v1", key: "instanceSegmentation", category: "model", tags: ["popular"] },
  { type: "roboflow_core/roboflow_instance_segmentation_model@v2", key: "instanceSegmentationModel", category: "model", tags: ["popular"] },
  { type: "roboflow_core/classification@v1", key: "classification", category: "model", tags: ["popular"] },
  { type: "roboflow_core/roboflow_classification_model@v2", key: "classificationModel", category: "model", tags: ["popular"] },
  { type: "roboflow_core/roboflow_multi_label_classification_model@v2", key: "multiLabelClassificationModel", category: "model" },
  { type: "roboflow_core/roboflow_keypoint_detection_model@v2", key: "keypointDetectionModel", category: "model" },
  { type: "roboflow_core/anthropic_claude@v3", key: "anthropicClaude", icon: "far fa-a", category: "model", tags: ["popular"] },
  { type: "roboflow_core/google_gemini@v3", key: "googleGemini", icon: "fa-brands fa-google", category: "model", tags: ["popular"] },
  { type: "roboflow_core/open_ai@v4", key: "openAi", icon: "fal fa-atom", category: "model", tags: ["popular"] },
  { type: "roboflow_core/depth_estimation@v1", key: "depthEstimation", icon: "fal fa-atom", category: "model" },
  { type: "roboflow_core/florence_2@v2", key: "florence2", icon: "fal fa-atom", category: "model" },
  { type: "roboflow_core/qwen25vl@v1", key: "qwen25vl", icon: "fal fa-atom", category: "model", tags: ["gpu"] },
  { type: "roboflow_core/smolvlm2@v1", key: "smolvlm2", icon: "fal fa-atom", category: "model", tags: ["popular"] },
  { type: "roboflow_core/moondream2@v1", key: "moondream2", icon: "fal fa-atom", category: "model" },
  { type: "roboflow_core/qwen3vl@v1", key: "qwen3vl", icon: "fal fa-atom", category: "model", tags: ["gpu"] },
  { type: "roboflow_core/google_vision_ocr@v1", key: "googleVisionOcr", icon: "fa-brands fa-google", category: "model" },
  { type: "roboflow_core/yolo_world_model@v1", key: "yoloWorldModel", icon: "fal fa-atom", category: "model" },
  { type: "roboflow_core/cog_vlm@v1", key: "cogVlm", icon: "fal fa-atom", category: "model", tags: ["gpu"] },
  { type: "roboflow_core/sam3@v3", key: "sam3", icon: "fa-solid fa-eye", category: "model", tags: ["gpu"] },
  { type: "roboflow_core/segment_anything@v1", key: "segmentAnything", icon: "fa-brands fa-meta", category: "model", tags: ["gpu"] },
  { type: "roboflow_core/clip@v1", key: "clip", icon: "far fa-paperclip", category: "model" },
  { type: "roboflow_core/perception_encoder@v1", key: "perceptionEncoder", icon: "far fa-paperclip", category: "model" },
  { type: "roboflow_core/clip_comparison@v2", key: "clipComparison", icon: "fak fa-message-image", category: "model" },
  { type: "roboflow_core/ocr_model@v1", key: "ocrModel", icon: "far fa-text", category: "model", tags: ["inDevelopment"] },
  { type: "roboflow_core/easy_ocr@v1", key: "easyOcr", icon: "far fa-text", category: "model" },
  { type: "roboflow_core/barcode_detector@v1", key: "barcodeDetector", icon: "far fa-barcode", category: "model" },
  { type: "roboflow_core/qr_code_detector@v1", key: "qrCodeDetector", icon: "fal fa-qrcode", category: "model" },
  { type: "roboflow_core/gaze@v1", key: "gazeDetection", icon: "far fa-eyes", category: "model" },
  { type: "roboflow_core/stability_ai_inpainting@v1", key: "stabilityAiInpainting", icon: "far fa-paintbrush", category: "model" },
  { type: "roboflow_core/stability_ai_outpainting@v1", key: "stabilityAiOutpainting", icon: "far fa-palette", category: "model" },
  { type: "roboflow_core/stability_ai_image_gen@v1", key: "stabilityAiImageGen", icon: "far fa-palette", category: "model" },
  { type: "roboflow_core/llama_3_2_vision@v1", key: "llama32Vision", icon: "far fa-brands fa-meta", category: "model" },
];

const MODEL_SCHEMAS: Record<string, StepSchema> = {
  "roboflow_core/object_detection@v1": modelInferenceSchema("model", "Object Detection Model"),
  "roboflow_core/instance_segmentation@v1": modelInferenceSchema("instance_segmentation", "Instance Segmentation Model", [
    ...MODEL_OUTPUTS,
    { name: "masks", label: "masks", icon: "far fa-object-intersect" },
  ]),
  "roboflow_core/classification@v1": modelInferenceSchema("classifier", "Classification Model"),
};

export function registerLegacyModelBlocks(): void {
  workflowRegistry.registerBlocks(MODEL_BLOCKS);
  workflowRegistry.registerSchemas(MODEL_SCHEMAS);
}
