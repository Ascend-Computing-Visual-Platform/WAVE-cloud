export type VisionFeature = {
  id: string;
  title: string;
  description: string;
};

export const VISION_FEATURES: VisionFeature[] = [
  {
    id: "save",
    title: "保存事件、图像与更多",
    description: "将模型预测、图像、设备信息及其他元数据集中存储。",
  },
  {
    id: "find",
    title: "精准查找特定事件",
    description: "查看分布式站点的事件，并按位置、结果及其他变量筛选。",
  },
  {
    id: "improve",
    title: "提升模型性能",
    description: "回顾图像并将其加入训练数据，持续改进模型表现。",
  },
];
