export type UniverseItem = {
  id: string;
  name: string;
  task_type: string;
  stars: number;
  downloads: number;
  tags: string[];
  thumbnail: string;
  description: string;
  readme: string;
};

export const UNIVERSE_ITEMS: UniverseItem[] = [
  {
    id: "coco-128",
    name: "COCO 128",
    task_type: "Object Detection",
    stars: 4200,
    downloads: 89000,
    tags: ["coco", "detection"],
    thumbnail: "https://picsum.photos/seed/coco128/400/240",
    description: "A subset of MS COCO for quick experiments.",
    readme: "## COCO 128\n\nSmall detection dataset for prototyping.",
  },
  {
    id: "seg-cityscapes",
    name: "Cityscapes Segmentation",
    task_type: "Segmentation",
    stars: 2100,
    downloads: 45000,
    tags: ["segmentation", "urban"],
    thumbnail: "https://picsum.photos/seed/city/400/240",
    description: "Urban scene segmentation benchmark.",
    readme: "## Cityscapes\n\nPixel-level street scene labels.",
  },
  {
    id: "cls-imagenet-mini",
    name: "ImageNet Mini",
    task_type: "Classification",
    stars: 980,
    downloads: 12000,
    tags: ["classification"],
    thumbnail: "https://picsum.photos/seed/imagenet/400/240",
    description: "Lightweight classification subset.",
    readme: "## ImageNet Mini\n\n100-class subset for education.",
  },
];

export function filterUniverse(
  items: UniverseItem[],
  q: string,
  taskType: string,
  tag: string,
): UniverseItem[] {
  return items.filter((item) => {
    if (taskType && item.task_type !== taskType) return false;
    if (tag && !item.tags.includes(tag)) return false;
    if (!q.trim()) return true;
    const lower = q.toLowerCase();
    return (
      item.name.toLowerCase().includes(lower) ||
      item.description.toLowerCase().includes(lower) ||
      item.tags.some((t) => t.includes(lower))
    );
  });
}
