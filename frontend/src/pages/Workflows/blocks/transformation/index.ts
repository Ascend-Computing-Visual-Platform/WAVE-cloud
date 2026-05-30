import { workflowRegistry } from "../../registry";
import type { BlockDefinition, StepSchema } from "../../registry/types";

const TRANSFORMATION_BLOCKS: BlockDefinition[] = [
  { type: "roboflow_core/crop@v1", key: "crop", icon: "far fa-crop-alt", category: "transformation" },
  { type: "roboflow_core/resize@v1", key: "resize", icon: "far fa-expand", category: "transformation" },
];

const TRANSFORMATION_SCHEMAS: Record<string, StepSchema> = {
  "roboflow_core/crop@v1": {
    stepName: "crop",
    category: "Crop",
    icon: "far fa-crop-alt",
    fields: [
      {
        kind: "image_ref",
        name: "image",
        label: "Image",
        required: true,
        icon: "far fa-image",
      },
    ],
    outputs: [{ name: "image", label: "image", icon: "far fa-image" }],
    defaultInputs: { image: "$inputs.image" },
  },
  "roboflow_core/resize@v1": {
    stepName: "resize",
    category: "Resize",
    icon: "far fa-expand",
    fields: [
      {
        kind: "image_ref",
        name: "image",
        label: "Image",
        required: true,
        icon: "far fa-image",
      },
      {
        kind: "number",
        name: "width",
        label: "Width",
        required: true,
        min: 1,
        max: 8192,
      },
      {
        kind: "number",
        name: "height",
        label: "Height",
        required: true,
        min: 1,
        max: 8192,
      },
    ],
    outputs: [{ name: "image", label: "image", icon: "far fa-image" }],
    defaultInputs: { image: "$inputs.image", width: 640, height: 640 },
  },
};

export function registerTransformationBlocks(): void {
  workflowRegistry.registerBlocks(TRANSFORMATION_BLOCKS);
  workflowRegistry.registerSchemas(TRANSFORMATION_SCHEMAS);
}
