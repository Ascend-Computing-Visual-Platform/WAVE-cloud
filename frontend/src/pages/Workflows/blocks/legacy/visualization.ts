import { workflowRegistry } from "../../registry";
import type { BlockDefinition, StepSchema } from "../../registry/types";
import { visualizationSchema } from "../shared/schemas";

const VISUALIZATION_BLOCKS: BlockDefinition[] = [
  { type: "roboflow_core/bounding_box_visualization@v1", key: "boundingBoxVisualization", icon: "far fa-object-group", category: "visualization", tags: ["popular"] },
  { type: "roboflow_core/polygon_visualization@v2", key: "polygonVisualization", icon: "far fa-shapes", category: "visualization", tags: ["popular"] },
  { type: "roboflow_core/label_visualization@v1", key: "labelVisualization", icon: "far fa-tag", category: "visualization", tags: ["popular"] },
  { type: "roboflow_core/classification_label_visualization@v1", key: "classificationLabelVisualization", icon: "far fa-tags", category: "visualization" },
  { type: "roboflow_core/background_color_visualization@v1", key: "backgroundColorVisualization", icon: "far fa-fill-drip", category: "visualization" },
  { type: "roboflow_core/text_display@v1", key: "textDisplay", icon: "far fa-font", category: "visualization" },
  { type: "roboflow_core/blur_visualization@v1", key: "blurVisualization", icon: "fad fa-glasses", category: "visualization" },
  { type: "roboflow_core/heatmap_visualization@v1", key: "heatmapVisualization", icon: "fas fa-fire", category: "visualization" },
  { type: "roboflow_core/circle_visualization@v1", key: "circleVisualization", icon: "far fa-circle", category: "visualization" },
  { type: "roboflow_core/icon_visualization@v1", key: "iconVisualization", icon: "far fa-image", category: "visualization" },
  { type: "roboflow_core/color_visualization@v1", key: "colorVisualization", icon: "far fa-palette", category: "visualization" },
  { type: "roboflow_core/corner_visualization@v1", key: "cornerVisualization", icon: "far fa-expand", category: "visualization" },
  { type: "roboflow_core/crop_visualization@v1", key: "cropVisualization", icon: "far fa-crop-alt", category: "visualization" },
  { type: "roboflow_core/dot_visualization@v1", key: "dotVisualization", icon: "fad fa-dot-circle", category: "visualization" },
  { type: "roboflow_core/ellipse_visualization@v1", key: "ellipseVisualization", icon: "fad fa-ring", category: "visualization" },
  { type: "roboflow_core/halo_visualization@v2", key: "haloVisualization", icon: "far fa-lightbulb-on", category: "visualization" },
  { type: "roboflow_core/mask_visualization@v1", key: "maskVisualization", icon: "far fa-mask", category: "visualization" },
  { type: "roboflow_core/pixelate_visualization@v1", key: "pixelateVisualization", icon: "fad fa-grid", category: "visualization" },
  { type: "roboflow_core/triangle_visualization@v1", key: "triangleVisualization", icon: "far fa-triangle", category: "visualization" },
  { type: "roboflow_core/line_counter_visualization@v1", key: "lineCounterVisualization", icon: "far fa-arrow-down-up-across-line", category: "visualization" },
  { type: "roboflow_core/polygon_zone_visualization@v1", key: "polygonZoneVisualization", icon: "far fa-hexagon", category: "visualization" },
  { type: "roboflow_core/model_comparison_visualization@v1", key: "modelComparisonVisualization", icon: "far fa-not-equal", category: "visualization" },
  { type: "roboflow_core/trace_visualization@v1", key: "traceVisualization", icon: "far fa-scribble", category: "visualization" },
  { type: "roboflow_core/reference_path_visualization@v1", key: "referencePathVisualization", icon: "fas fa-road", category: "visualization" },
  { type: "roboflow_core/keypoint_visualization@v1", key: "keypointVisualization", icon: "far fa-braille", category: "visualization" },
  { type: "roboflow_core/grid_visualization@v1", key: "gridVisualization", icon: "far fa-grid", category: "visualization" },
];

const VISUALIZATION_SCHEMAS: Record<string, StepSchema> = {
  "roboflow_core/bounding_box_visualization@v1": visualizationSchema(
    "bounding_box_visualization",
    "Bounding Box Visualization",
    "far fa-object-group",
  ),
  "roboflow_core/label_visualization@v1": visualizationSchema(
    "label_visualization",
    "Label Visualization",
    "far fa-tag",
  ),
};

export function registerLegacyVisualizationBlocks(): void {
  workflowRegistry.registerBlocks(VISUALIZATION_BLOCKS);
  workflowRegistry.registerSchemas(VISUALIZATION_SCHEMAS);
}
