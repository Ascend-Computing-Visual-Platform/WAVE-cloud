import type { StepSchema } from "../../../registry/types";
import {
  EMBEDDING_OUTPUTS,
  KEYPOINT_OUTPUTS,
  MODEL_OUTPUTS,
  TEXT_OUTPUTS,
  imageOnlyModelSchema,
  modelInferenceSchema,
  vlmModelSchema,
} from "../../shared/schemas";

/** Per-block StepSchema entries for all legacy model blocks. */
export const LEGACY_MODEL_SCHEMAS: Record<string, StepSchema> = {
  "roboflow_core/object_detection@v1": modelInferenceSchema("object_detection", "Object Detection"),
  "roboflow_core/roboflow_object_detection_model@v2": modelInferenceSchema(
    "object_detection_model",
    "Object Detection Model",
  ),
  "roboflow_core/instance_segmentation@v1": modelInferenceSchema(
    "instance_segmentation",
    "Instance Segmentation",
    [
      ...MODEL_OUTPUTS,
      { name: "masks", label: "masks", icon: "far fa-object-intersect" },
    ],
  ),
  "roboflow_core/roboflow_instance_segmentation_model@v2": modelInferenceSchema(
    "instance_segmentation_model",
    "Instance Segmentation Model",
    [
      ...MODEL_OUTPUTS,
      { name: "masks", label: "masks", icon: "far fa-object-intersect" },
    ],
  ),
  "roboflow_core/classification@v1": modelInferenceSchema("classification", "Classification"),
  "roboflow_core/roboflow_classification_model@v2": modelInferenceSchema(
    "classification_model",
    "Classification Model",
  ),
  "roboflow_core/roboflow_multi_label_classification_model@v2": modelInferenceSchema(
    "multi_label_classification_model",
    "Multi-Label Classification Model",
  ),
  "roboflow_core/roboflow_keypoint_detection_model@v2": modelInferenceSchema(
    "keypoint_detection_model",
    "Keypoint Detection Model",
    KEYPOINT_OUTPUTS,
  ),
  "roboflow_core/anthropic_claude@v3": vlmModelSchema(
    "anthropic_claude",
    "Anthropic Claude",
    "far fa-a",
  ),
  "roboflow_core/google_gemini@v3": vlmModelSchema(
    "google_gemini",
    "Google Gemini",
    "fa-brands fa-google",
  ),
  "roboflow_core/open_ai@v4": vlmModelSchema("open_ai", "OpenAI", "fal fa-atom"),
  "roboflow_core/depth_estimation@v1": imageOnlyModelSchema(
    "depth_estimation",
    "Depth Estimation",
    "fal fa-atom",
    [
      { name: "depth_map", label: "depth_map", icon: "far fa-layer-group" },
      { name: "inference_id", label: "inference_id", icon: "far fa-id-badge" },
    ],
  ),
  "roboflow_core/florence_2@v2": vlmModelSchema("florence_2", "Florence-2", "fal fa-atom"),
  "roboflow_core/qwen25vl@v1": vlmModelSchema("qwen25vl", "Qwen2.5-VL", "fal fa-atom"),
  "roboflow_core/smolvlm2@v1": vlmModelSchema("smolvlm2", "SmolVLM2", "fal fa-atom"),
  "roboflow_core/moondream2@v1": vlmModelSchema("moondream2", "Moondream2", "fal fa-atom"),
  "roboflow_core/qwen3vl@v1": vlmModelSchema("qwen3vl", "Qwen3-VL", "fal fa-atom"),
  "roboflow_core/google_vision_ocr@v1": imageOnlyModelSchema(
    "google_vision_ocr",
    "Google Vision OCR",
    "fa-brands fa-google",
    TEXT_OUTPUTS,
  ),
  "roboflow_core/yolo_world_model@v1": modelInferenceSchema(
    "yolo_world_model",
    "YOLO-World Model",
    MODEL_OUTPUTS,
  ),
  "roboflow_core/cog_vlm@v1": vlmModelSchema("cog_vlm", "CogVLM", "fal fa-atom"),
  "roboflow_core/sam3@v3": {
    ...vlmModelSchema("sam3", "SAM 3", "fa-solid fa-eye"),
    fields: [
      {
        kind: "image_ref",
        name: "images",
        label: "Image",
        required: true,
        hintKey: "blocks.fieldHints.imageSegmentation",
        icon: "far fa-image",
      },
      {
        kind: "text",
        name: "prompt",
        label: "Text Prompt",
        required: true,
        hintKey: "blocks.fieldHints.textPromptSegment",
      },
    ],
    outputs: [
      { name: "masks", label: "masks", icon: "far fa-object-intersect" },
      { name: "predictions", label: "predictions", icon: "far fa-object-intersect" },
    ],
  },
  "roboflow_core/segment_anything@v1": imageOnlyModelSchema(
    "segment_anything",
    "Segment Anything 2",
    "fa-brands fa-meta",
    [
      ...MODEL_OUTPUTS,
      { name: "masks", label: "masks", icon: "far fa-object-intersect" },
    ],
    [
      {
        kind: "image_ref",
        name: "box",
        label: "Box Prompt",
        hintKey: "blocks.fieldHints.optionalBboxPrompt",
        icon: "far fa-object-group",
      },
    ],
  ),
  "roboflow_core/clip@v1": imageOnlyModelSchema(
    "clip",
    "CLIP Embeddings",
    "far fa-paperclip",
    EMBEDDING_OUTPUTS,
    [
      {
        kind: "text",
        name: "text",
        label: "Text",
        hintKey: "blocks.fieldHints.optionalClipText",
      },
    ],
  ),
  "roboflow_core/perception_encoder@v1": imageOnlyModelSchema(
    "perception_encoder",
    "Perception Encoder",
    "far fa-paperclip",
    EMBEDDING_OUTPUTS,
  ),
  "roboflow_core/clip_comparison@v2": {
    stepName: "clip_comparison",
    category: "CLIP Comparison",
    icon: "fak fa-message-image",
    fields: [
      {
        kind: "image_ref",
        name: "image",
        label: "Image",
        required: true,
        icon: "far fa-image",
      },
      {
        kind: "text",
        name: "text",
        label: "Text",
        required: true,
        hintKey: "blocks.fieldHints.textCompareEmbedding",
      },
    ],
    outputs: [
      { name: "similarity", label: "similarity", icon: "far fa-chart-line" },
    ],
    defaultInputs: { image: "$inputs.image", text: "" },
  },
  "roboflow_core/ocr_model@v1": imageOnlyModelSchema(
    "ocr_model",
    "OCR Model",
    "far fa-text",
    TEXT_OUTPUTS,
  ),
  "roboflow_core/easy_ocr@v1": imageOnlyModelSchema(
    "easy_ocr",
    "EasyOCR",
    "far fa-text",
    TEXT_OUTPUTS,
  ),
  "roboflow_core/barcode_detector@v1": imageOnlyModelSchema(
    "barcode_detector",
    "Barcode Detector",
    "far fa-barcode",
  ),
  "roboflow_core/qr_code_detector@v1": imageOnlyModelSchema(
    "qr_code_detector",
    "QR Code Detector",
    "fal fa-qrcode",
  ),
  "roboflow_core/gaze@v1": imageOnlyModelSchema(
    "gaze_detection",
    "Gaze Detection",
    "far fa-eyes",
    [
      { name: "gaze", label: "gaze", icon: "far fa-eyes" },
      { name: "inference_id", label: "inference_id", icon: "far fa-id-badge" },
    ],
  ),
  "roboflow_core/stability_ai_inpainting@v1": imageOnlyModelSchema(
    "stability_ai_inpainting",
    "Stability AI Inpainting",
    "far fa-paintbrush",
    [{ name: "image", label: "image", icon: "far fa-image" }],
    [
      {
        kind: "image_ref",
        name: "mask",
        label: "Mask",
        required: true,
        hintKey: "blocks.fieldHints.maskInpainting",
        icon: "far fa-mask",
      },
      {
        kind: "text",
        name: "prompt",
        label: "Prompt",
        required: true,
        hintKey: "blocks.fieldHints.inpaintDescription",
      },
    ],
  ),
  "roboflow_core/stability_ai_outpainting@v1": imageOnlyModelSchema(
    "stability_ai_outpainting",
    "Stability AI Outpainting",
    "far fa-palette",
    [{ name: "image", label: "image", icon: "far fa-image" }],
    [
      {
        kind: "text",
        name: "prompt",
        label: "Prompt",
        required: true,
      },
      {
        kind: "select",
        name: "direction",
        label: "Direction",
        options: [
          { value: "up", label: "Up" },
          { value: "down", label: "Down" },
          { value: "left", label: "Left" },
          { value: "right", label: "Right" },
        ],
      },
    ],
  ),
  "roboflow_core/stability_ai_image_gen@v1": {
    stepName: "stability_ai_image_gen",
    category: "Stability AI Image Gen",
    icon: "far fa-palette",
    fields: [
      {
        kind: "text",
        name: "prompt",
        label: "Prompt",
        required: true,
        hintKey: "blocks.fieldHints.textPromptGeneration",
      },
      {
        kind: "image_ref",
        name: "init_image",
        label: "Init Image",
        hintKey: "blocks.fieldHints.optionalReferenceImage",
        icon: "far fa-image",
      },
    ],
    outputs: [{ name: "image", label: "image", icon: "far fa-image" }],
    defaultInputs: { prompt: "", init_image: "" },
  },
  "roboflow_core/llama_3_2_vision@v1": vlmModelSchema(
    "llama_3_2_vision",
    "Llama 3.2 Vision",
    "far fa-brands fa-meta",
  ),
};
