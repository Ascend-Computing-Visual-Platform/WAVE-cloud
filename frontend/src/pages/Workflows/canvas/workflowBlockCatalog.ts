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

import i18n from "@/i18n";

type BlockSectionDef = {
  id: string;
  titleKey: string;
  descriptionKey: string;
  icon: string;
  colorClass: string;
  items: { type: string; labelKey: string; custom?: boolean }[];
};

const BLOCK_SECTION_DEFS: BlockSectionDef[] = [
  {
    id: "model",
    titleKey: "blocks.model.title",
    descriptionKey: "blocks.model.description",
    icon: "far fa-chart-network",
    colorClass: "purboflow",
    items: [
      { type: "roboflow_core/object_detection@v1", labelKey: "blocks.objectDetection" },
      { type: "roboflow_core/instance_segmentation@v1", labelKey: "blocks.instanceSegmentation" },
      { type: "roboflow_core/classification@v1", labelKey: "blocks.classification" },
    ],
  },
  {
    id: "visualization",
    titleKey: "blocks.visualization.title",
    descriptionKey: "blocks.visualization.description",
    icon: "far fa-object-group",
    colorClass: "blue",
    items: [
      { type: "roboflow_core/bounding_box_visualization@v1", labelKey: "blocks.boundingBoxVisualization" },
      { type: "roboflow_core/label_visualization@v1", labelKey: "blocks.labelVisualization" },
    ],
  },
  {
    id: "flow_control",
    titleKey: "blocks.flowControl.title",
    descriptionKey: "blocks.flowControl.description",
    icon: "far fa-code-branch",
    colorClass: "yellow",
    items: [
      { type: "roboflow_core/filter@v1", labelKey: "blocks.filter" },
      { type: "roboflow_core/continue_if@v1", labelKey: "blocks.continueIf" },
    ],
  },
  {
    id: "transformation",
    titleKey: "blocks.transformation.title",
    descriptionKey: "blocks.transformation.description",
    icon: "far fa-crop-alt",
    colorClass: "green",
    items: [
      { type: "roboflow_core/crop@v1", labelKey: "blocks.crop" },
      { type: "roboflow_core/resize@v1", labelKey: "blocks.resize" },
    ],
  },
  {
    id: "custom",
    titleKey: "blocks.custom.title",
    descriptionKey: "blocks.custom.description",
    icon: "far fa-code",
    colorClass: "brown",
    items: [{ type: "custom/python_block@v1", labelKey: "blocks.pythonBlock", custom: true }],
  },
];

export function getWorkflowBlockSections(): WorkflowBlockSection[] {
  return BLOCK_SECTION_DEFS.map((section) => ({
    id: section.id,
    title: i18n.t(`workflows:${section.titleKey}`),
    description: i18n.t(`workflows:${section.descriptionKey}`),
    icon: section.icon,
    colorClass: section.colorClass,
    items: section.items.map(
      (item): WorkflowBlockItem => ({
        type: item.type,
        label: i18n.t(`workflows:${item.labelKey}`),
        custom: item.custom,
      }),
    ),
  }));
}

export function getBlockColorClass(blockType: string): string {
  for (const section of BLOCK_SECTION_DEFS) {
    if (section.items.some((item) => item.type === blockType)) {
      return section.colorClass;
    }
  }
  return "purboflow";
}

/** Static snapshot at module load; prefer getWorkflowBlockSections() in React components. */
export const WORKFLOW_BLOCK_SECTIONS = getWorkflowBlockSections();
