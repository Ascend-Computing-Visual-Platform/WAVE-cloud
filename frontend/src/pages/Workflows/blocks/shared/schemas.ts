import type { StepField, StepOutput, StepSchema } from "../../registry/types";

export const MODEL_INPUT_FIELDS: StepField[] = [
  {
    kind: "image_ref",
    name: "images",
    label: "Image",
    required: true,
    hintKey: "blocks.fieldHints.imageToInfer",
    icon: "far fa-image",
  },
  {
    kind: "model",
    name: "model_id",
    label: "Model",
    required: true,
    hintKey: "blocks.fieldHints.roboflowModelId",
  },
  {
    kind: "select",
    name: "confidence_mode",
    label: "Confidence Mode",
    hintKey: "blocks.fieldHints.confidenceMode",
    options: [
      { value: "best", label: "Best (Recommended)" },
      { value: "custom", label: "Custom" },
    ],
  },
];

export const MODEL_OUTPUTS: StepOutput[] = [
  { name: "inference_id", label: "inference_id", icon: "far fa-id-badge" },
  { name: "predictions", label: "predictions", icon: "far fa-object-intersect" },
  { name: "model_id", label: "model_id", icon: "far fa-diagram-project" },
];

export const MODEL_DEFAULT_INPUTS = {
  images: "$inputs.image",
  model_id: "",
  confidence_mode: "best",
};

export function modelInferenceSchema(
  stepName: string,
  category: string,
  outputs: StepOutput[] = MODEL_OUTPUTS,
): StepSchema {
  return {
    stepName,
    category,
    icon: "far fa-diagram-project",
    fields: MODEL_INPUT_FIELDS,
    outputs,
    defaultInputs: { ...MODEL_DEFAULT_INPUTS },
  };
}

export const PREDICTIONS_FILTER_FIELDS: StepField[] = [
  {
    kind: "image_ref",
    name: "predictions",
    label: "Predictions",
    required: true,
    hintKey: "blocks.fieldHints.predictionsToFilter",
    icon: "far fa-object-intersect",
  },
];

export const PREDICTIONS_OUTPUT: StepOutput[] = [
  { name: "predictions", label: "predictions", icon: "far fa-object-intersect" },
];

export function visualizationSchema(
  stepName: string,
  category: string,
  icon: string,
  extraFields: StepField[] = [],
): StepSchema {
  return {
    stepName,
    category,
    icon,
    fields: [
      {
        kind: "image_ref",
        name: "image",
        label: "Image",
        required: true,
        hintKey: "blocks.fieldHints.baseImageRender",
        icon: "far fa-image",
      },
      {
        kind: "image_ref",
        name: "predictions",
        label: "Predictions",
        required: true,
        hintKey: "blocks.fieldHints.modelPredictionsViz",
        icon: "far fa-object-intersect",
      },
      ...extraFields,
    ],
    outputs: [{ name: "image", label: "image", icon: "far fa-image" }],
    defaultInputs: { image: "$inputs.image", predictions: "" },
  };
}

export function valueRefField(
  name: string,
  label: string,
  opts?: { required?: boolean; hintKey?: string; icon?: string; placeholder?: string },
): StepField {
  return { kind: "value_ref", name, label, ...opts };
}

const VLM_PROMPT_FIELD: StepField = {
  kind: "text",
  name: "prompt",
  label: "Prompt",
  required: true,
  hintKey: "blocks.fieldHints.vlmInstruction",
  placeholder: "Describe what to detect or answer…",
};

const VLM_OUTPUTS: StepOutput[] = [
  { name: "output", label: "output", icon: "far fa-comment" },
  { name: "inference_id", label: "inference_id", icon: "far fa-id-badge" },
];

export function vlmModelSchema(
  stepName: string,
  category: string,
  icon: string,
  advancedFields?: StepField[],
): StepSchema {
  return {
    stepName,
    category,
    icon,
    fields: [
      {
        kind: "image_ref",
        name: "images",
        label: "Image",
        required: true,
        hintKey: "blocks.fieldHints.vlmImage",
        icon: "far fa-image",
      },
      VLM_PROMPT_FIELD,
    ],
    advancedFields,
    outputs: VLM_OUTPUTS,
    defaultInputs: { images: "$inputs.image", prompt: "" },
  };
}

export function imageOnlyModelSchema(
  stepName: string,
  category: string,
  icon: string,
  outputs: StepOutput[] = MODEL_OUTPUTS,
  extraFields: StepField[] = [],
): StepSchema {
  return {
    stepName,
    category,
    icon,
    fields: [
      {
        kind: "image_ref",
        name: "images",
        label: "Image",
        required: true,
        hintKey: "blocks.fieldHints.imageToProcess",
        icon: "far fa-image",
      },
      ...extraFields,
    ],
    outputs,
    defaultInputs: { images: "$inputs.image" },
  };
}

export const KEYPOINT_OUTPUTS: StepOutput[] = [
  ...MODEL_OUTPUTS,
  { name: "keypoints", label: "keypoints", icon: "far fa-braille" },
];

export const TEXT_OUTPUTS: StepOutput[] = [
  { name: "text", label: "text", icon: "far fa-text" },
  { name: "inference_id", label: "inference_id", icon: "far fa-id-badge" },
];

export const EMBEDDING_OUTPUTS: StepOutput[] = [
  { name: "embeddings", label: "embeddings", icon: "far fa-vector-square" },
];
