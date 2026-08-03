import { workflowRegistry } from "../../registry";
import type { BlockDefinition, StepSchema } from "../../registry/types";
import "./registerFieldComponents";

const ANNOTATION_BLOCKS: BlockDefinition[] = [
  {
    type: "wave/bounding_box_annotation@v1",
    key: "boundingBoxAnnotation",
    icon: "far fa-vector-square",
    category: "annotation",
    tags: ["popular"],
  },
  {
    type: "wave/polygon_annotation@v1",
    key: "polygonAnnotation",
    icon: "far fa-draw-polygon",
    category: "annotation",
    tags: ["popular"],
  },
  {
    type: "wave/semantic_segmentation_annotation@v1",
    key: "semanticSegmentationAnnotation",
    icon: "far fa-object-ungroup",
    category: "annotation",
  },
  {
    type: "wave/keypoint_annotation@v1",
    key: "keypointAnnotation",
    icon: "far fa-braille",
    category: "annotation",
  },
  {
    type: "wave/auto_annotation@v1",
    key: "autoAnnotation",
    icon: "far fa-wand-magic-sparkles",
    category: "annotation",
    tags: ["popular", "gpu"],
  },
];

const IMAGE_INPUT_FIELD = {
  kind: "image_ref" as const,
  name: "images",
  label: "Images",
  required: true,
  hintKey: "blocks.fieldHints.imagesToAnnotate",
  icon: "far fa-images",
};

const ANNOTATION_OUTPUT = [
  { name: "annotations", label: "annotations", icon: "far fa-tags" },
  { name: "dataset", label: "dataset", icon: "far fa-database" },
];

const ANNOTATION_SCHEMAS: Record<string, StepSchema> = {
  "wave/bounding_box_annotation@v1": {
    stepName: "bbox_annotation",
    category: "Bounding Box Annotation",
    icon: "far fa-vector-square",
    fields: [
      IMAGE_INPUT_FIELD,
      {
        kind: "custom",
        name: "label_classes",
        label: "Label Classes",
        required: true,
        hintKey: "blocks.fieldHints.classNamesComma",
        placeholder: "person, car, dog",
        componentKey: "label_classes",
      },
      {
        kind: "custom",
        name: "annotation_config",
        label: "Annotation Config",
        componentKey: "bbox_config",
      },
    ],
    outputs: ANNOTATION_OUTPUT,
    defaultInputs: { images: "$inputs.image", label_classes: "", annotation_config: "{}" },
  },
  "wave/polygon_annotation@v1": {
    stepName: "polygon_annotation",
    category: "Polygon Annotation",
    icon: "far fa-draw-polygon",
    fields: [
      IMAGE_INPUT_FIELD,
      {
        kind: "custom",
        name: "label_classes",
        label: "Label Classes",
        required: true,
        placeholder: "region_a, region_b",
        componentKey: "label_classes",
      },
    ],
    outputs: ANNOTATION_OUTPUT,
    defaultInputs: { images: "$inputs.image", label_classes: "" },
  },
  "wave/semantic_segmentation_annotation@v1": {
    stepName: "semantic_segmentation",
    category: "Semantic Segmentation",
    icon: "far fa-object-ungroup",
    fields: [
      IMAGE_INPUT_FIELD,
      {
        kind: "number",
        name: "num_classes",
        label: "Number of Classes",
        required: true,
        min: 2,
        max: 256,
      },
    ],
    outputs: [
      { name: "masks", label: "masks", icon: "far fa-mask" },
      ...ANNOTATION_OUTPUT,
    ],
    defaultInputs: { images: "$inputs.image", num_classes: 2 },
  },
  "wave/keypoint_annotation@v1": {
    stepName: "keypoint_annotation",
    category: "Keypoint Annotation",
    icon: "far fa-braille",
    fields: [
      IMAGE_INPUT_FIELD,
      {
        kind: "text",
        name: "skeleton_template",
        label: "Skeleton Template",
        hintKey: "blocks.fieldHints.keypointsJsonSkeleton",
      },
    ],
    outputs: ANNOTATION_OUTPUT,
    defaultInputs: { images: "$inputs.image", skeleton_template: "{}" },
  },
  "wave/auto_annotation@v1": {
    stepName: "auto_annotation",
    category: "Auto Annotation",
    icon: "far fa-wand-magic-sparkles",
    fields: [
      IMAGE_INPUT_FIELD,
      {
        kind: "model",
        name: "model_id",
        label: "Pre-label Model",
        required: true,
        hintKey: "blocks.fieldHints.draftAnnotationModel",
      },
      {
        kind: "number",
        name: "confidence_threshold",
        label: "Confidence Threshold",
        min: 0,
        max: 1,
        step: 0.05,
      },
    ],
    outputs: [
      ...ANNOTATION_OUTPUT,
      { name: "review_queue", label: "review_queue", icon: "far fa-clipboard-check" },
    ],
    defaultInputs: {
      images: "$inputs.image",
      model_id: "",
      confidence_threshold: 0.5,
    },
  },
};

export function registerAnnotationBlocks(): void {
  workflowRegistry.registerBlocks(ANNOTATION_BLOCKS);
  workflowRegistry.registerSchemas(ANNOTATION_SCHEMAS);
}
