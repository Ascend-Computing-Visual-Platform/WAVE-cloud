export type ProjectTypeId =
  | "object-detection"
  | "classification"
  | "segmentation"
  | "keypoint-detection"
  | "multimodal";

export type ProjectTypeDef = {
  id: ProjectTypeId;
  label: string;
  description: string;
  chips: Array<{ icon: string; label: string }>;
  gradient: string;
  hidden?: boolean;
};

export const PROJECT_TYPES: ProjectTypeDef[] = [
  {
    id: "object-detection",
    label: "Object Detection",
    description: "Identify objects and their positions with bounding boxes.",
    chips: [
      { icon: "far fa-draw-square", label: "Bounding Boxes" },
      { icon: "far fa-hashtag", label: "Counts" },
      { icon: "far fa-route", label: "Tracking" },
    ],
    gradient:
      "linear-gradient(135deg, #c4b5fd 0%, #818cf8 50%, #38bdf8 100%)",
  },
  {
    id: "classification",
    label: "Classification",
    description: "Assign labels to the entire image.",
    chips: [
      { icon: "far fa-image", label: "Image Labels" },
      { icon: "far fa-filter", label: "Filtering" },
      { icon: "far fa-check", label: "Content Moderation" },
    ],
    gradient:
      "linear-gradient(135deg, #fde68a 0%, #fbbf24 50%, #f97316 100%)",
  },
  {
    id: "segmentation",
    label: "Instance Segmentation",
    description: "Detect multiple objects and their actual shape.",
    chips: [
      { icon: "far fa-draw-polygon", label: "Polygons" },
      { icon: "far fa-ruler", label: "Measuring" },
      { icon: "far fa-shapes", label: "Odd Shapes" },
    ],
    gradient:
      "linear-gradient(135deg, #f9a8d4 0%, #c084fc 50%, #a78bfa 100%)",
  },
  {
    id: "keypoint-detection",
    label: "Keypoint Detection",
    description: 'Identify keypoints ("skeletons") on subjects.',
    chips: [
      { icon: "far fa-person", label: "Skeleton Structure" },
      { icon: "far fa-person-running", label: "Pose Estimation" },
    ],
    gradient:
      "linear-gradient(135deg, #6ee7b7 0%, #34d399 50%, #10b981 100%)",
  },
  {
    id: "multimodal",
    label: "Multimodal",
    description: "Describe images using text pairs.",
    chips: [
      { icon: "far fa-comment", label: "Prompts" },
      { icon: "far fa-circle-question", label: "Visual Q&A" },
      { icon: "far fa-image", label: "Captions" },
    ],
    gradient:
      "linear-gradient(135deg, #93c5fd 0%, #60a5fa 50%, #3b82f6 100%)",
    hidden: true,
  },
];

export const LICENSE_OPTIONS = [
  "CC BY 4.0",
  "CC BY-SA 4.0",
  "MIT",
  "Private",
] as const;
