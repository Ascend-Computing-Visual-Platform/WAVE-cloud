export type WorkflowBlockItem = {
  type: string;
  label: string;
  custom?: boolean;
};

export type WorkflowBlockSection = {
  id: string;
  title: string;
  description: string;
  icon: string;
  colorClass: string;
  items: WorkflowBlockItem[];
};

export const WORKFLOW_BLOCK_SECTIONS: WorkflowBlockSection[] = [
  {
    id: "model",
    title: "Model",
    description: "Run a fine-tuned or foundational vision model.",
    icon: "far fa-chart-network",
    colorClass: "purboflow",
    items: [
      { type: "roboflow_core/object_detection@v1", label: "Object Detection" },
      { type: "roboflow_core/instance_segmentation@v1", label: "Instance Segmentation" },
      { type: "roboflow_core/classification@v1", label: "Classification" },
    ],
  },
  {
    id: "visualization",
    title: "Visualization",
    description: "Visualize the output of a model.",
    icon: "far fa-object-group",
    colorClass: "blue",
    items: [
      { type: "roboflow_core/bounding_box_visualization@v1", label: "Bounding Box Visualization" },
      { type: "roboflow_core/label_visualization@v1", label: "Label Visualization" },
    ],
  },
  {
    id: "flow_control",
    title: "Logic and Branching",
    description: "Control the flow of your workflow.",
    icon: "far fa-code-branch",
    colorClass: "yellow",
    items: [
      { type: "roboflow_core/filter@v1", label: "Filter" },
      { type: "roboflow_core/continue_if@v1", label: "Continue If" },
    ],
  },
  {
    id: "transformation",
    title: "Transformation",
    description: "Manipulate image and prediction data.",
    icon: "far fa-crop-alt",
    colorClass: "green",
    items: [
      { type: "roboflow_core/crop@v1", label: "Crop" },
      { type: "roboflow_core/resize@v1", label: "Resize" },
    ],
  },
  {
    id: "custom",
    title: "Custom",
    description: "Create custom blocks for tasks default blocks don't support.",
    icon: "far fa-code",
    colorClass: "brown",
    items: [{ type: "custom/python_block@v1", label: "Python Block", custom: true }],
  },
];

export function getBlockColorClass(blockType: string): string {
  for (const section of WORKFLOW_BLOCK_SECTIONS) {
    if (section.items.some((item) => item.type === blockType)) {
      return section.colorClass;
    }
  }
  return "purboflow";
}
