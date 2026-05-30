import type { StepField, StepOutput, StepSchema } from "../../registry/types";

export const MODEL_INPUT_FIELDS: StepField[] = [
  {
    kind: "image_ref",
    name: "images",
    label: "Image",
    required: true,
    hint: "The image to infer on.",
    icon: "far fa-image",
  },
  {
    kind: "model",
    name: "model_id",
    label: "Model",
    required: true,
    hint: "Roboflow model identifier.",
  },
  {
    kind: "select",
    name: "confidence_mode",
    label: "Confidence Mode",
    hint: "How confidence thresholds are determined.",
    options: [
      { value: "best", label: "Best (Recommended)" },
      { value: "custom", label: "Custom" },
    ],
  },
];

export const MODEL_OUTPUTS: StepOutput[] = [
  { name: "inference_id", label: "inference_id", icon: "far fa-id-badge" },
  { name: "predictions", label: "predictions", icon: "far fa-object-intersect" },
  { name: "model_id", label: "model_id", icon: "far fa-chart-network" },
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
    icon: "far fa-chart-network",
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
    hint: "Predictions to filter.",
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
        icon: "far fa-image",
      },
      {
        kind: "image_ref",
        name: "predictions",
        label: "Predictions",
        required: true,
        icon: "far fa-object-intersect",
      },
    ],
    outputs: [{ name: "image", label: "image", icon: "far fa-image" }],
    defaultInputs: { image: "$inputs.image", predictions: "" },
  };
}
