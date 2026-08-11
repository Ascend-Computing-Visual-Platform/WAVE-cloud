import type { StepSchema } from "../../../registry/types";
import { visualizationSchema } from "../../shared/schemas";

const VIZ_ENTRIES: Array<{
  type: string;
  stepName: string;
  category: string;
  icon: string;
}> = [
  { type: "roboflow_core/bounding_box_visualization@v1", stepName: "bounding_box_visualization", category: "Bounding Box Visualization", icon: "far fa-object-group" },
  { type: "roboflow_core/polygon_visualization@v2", stepName: "polygon_visualization", category: "Polygon Visualization", icon: "far fa-shapes" },
  { type: "roboflow_core/label_visualization@v1", stepName: "label_visualization", category: "Label Visualization", icon: "far fa-tag" },
  { type: "roboflow_core/classification_label_visualization@v1", stepName: "classification_label_visualization", category: "Classification Label Visualization", icon: "far fa-tags" },
  { type: "roboflow_core/background_color_visualization@v1", stepName: "background_color_visualization", category: "Background Color Visualization", icon: "far fa-fill-drip" },
  { type: "roboflow_core/text_display@v1", stepName: "text_display", category: "Text Display", icon: "far fa-font" },
  { type: "roboflow_core/blur_visualization@v1", stepName: "blur_visualization", category: "Blur Visualization", icon: "fad fa-glasses" },
  { type: "roboflow_core/heatmap_visualization@v1", stepName: "heatmap_visualization", category: "Heatmap Visualization", icon: "fas fa-fire" },
  { type: "roboflow_core/circle_visualization@v1", stepName: "circle_visualization", category: "Circle Visualization", icon: "far fa-circle" },
  { type: "roboflow_core/icon_visualization@v1", stepName: "icon_visualization", category: "Icon Visualization", icon: "far fa-image" },
  { type: "roboflow_core/color_visualization@v1", stepName: "color_visualization", category: "Color Visualization", icon: "far fa-palette" },
  { type: "roboflow_core/corner_visualization@v1", stepName: "corner_visualization", category: "Corner Visualization", icon: "far fa-expand" },
  { type: "roboflow_core/crop_visualization@v1", stepName: "crop_visualization", category: "Crop Visualization", icon: "far fa-crop-alt" },
  { type: "roboflow_core/dot_visualization@v1", stepName: "dot_visualization", category: "Dot Visualization", icon: "fad fa-dot-circle" },
  { type: "roboflow_core/ellipse_visualization@v1", stepName: "ellipse_visualization", category: "Ellipse Visualization", icon: "fad fa-ring" },
  { type: "roboflow_core/halo_visualization@v2", stepName: "halo_visualization", category: "Halo Visualization", icon: "far fa-lightbulb" },
  { type: "roboflow_core/mask_visualization@v1", stepName: "mask_visualization", category: "Mask Visualization", icon: "far fa-mask" },
  { type: "roboflow_core/pixelate_visualization@v1", stepName: "pixelate_visualization", category: "Pixelate Visualization", icon: "fad fa-table-cells" },
  { type: "roboflow_core/triangle_visualization@v1", stepName: "triangle_visualization", category: "Triangle Visualization", icon: "far fa-triangle-exclamation" },
  { type: "roboflow_core/line_counter_visualization@v1", stepName: "line_counter_visualization", category: "Line Counter Visualization", icon: "far fa-arrow-down-up-across-line" },
  { type: "roboflow_core/polygon_zone_visualization@v1", stepName: "polygon_zone_visualization", category: "Polygon Zone Visualization", icon: "far fa-circle-half-stroke" },
  { type: "roboflow_core/model_comparison_visualization@v1", stepName: "model_comparison_visualization", category: "Model Comparison Visualization", icon: "far fa-not-equal" },
  { type: "roboflow_core/trace_visualization@v1", stepName: "trace_visualization", category: "Trace Visualization", icon: "far fa-pen" },
  { type: "roboflow_core/reference_path_visualization@v1", stepName: "reference_path_visualization", category: "Reference Path Visualization", icon: "fas fa-road" },
  { type: "roboflow_core/keypoint_visualization@v1", stepName: "keypoint_visualization", category: "Keypoint Visualization", icon: "far fa-braille" },
  { type: "roboflow_core/grid_visualization@v1", stepName: "grid_visualization", category: "Grid Visualization", icon: "far fa-table-cells" },
];

export const LEGACY_VISUALIZATION_SCHEMAS: Record<string, StepSchema> =
  Object.fromEntries(
    VIZ_ENTRIES.map(({ type, stepName, category, icon }) => [
      type,
      visualizationSchema(stepName, category, icon),
    ]),
  );
