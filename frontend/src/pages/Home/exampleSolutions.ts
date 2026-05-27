export type ExampleSolution = {
  id: string;
  title: string;
  description: string;
  prompt: string;
  poster: string;
  video?: string;
};

export const EXAMPLE_SOLUTIONS: ExampleSolution[] = [
  {
    id: "vehicle-dwell",
    title: "车辆停留时长",
    description: "测量车辆在指定区域（车位、车道、上下客区）的停留时间。",
    prompt:
      "帮我构建一个计算机视觉方案：检测车辆并统计其在指定区域内的停留时长，用于停车场或车道监控。",
    poster: "/examples/vehicle-dwell.svg",
  },
  {
    id: "ball-detection",
    title: "足球检测",
    description: "在场上检测足球、球员及关键点。",
    prompt:
      "帮我构建足球场景检测工作流：检测足球、球员，并可在画面上标注关键位置。",
    poster: "/examples/ball-detection.svg",
  },
  {
    id: "bottle-counting",
    title: "瓶装计数",
    description: "统计传送带上移动的瓶子数量。",
    prompt:
      "帮我构建传送带瓶子检测与计数方案，并在视频流上显示实时计数。",
    poster: "/examples/bottle-counting.svg",
  },
];
