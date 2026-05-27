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

export const VISION_EVENT_TYPES = [
  { id: "quality_check", label: "质量检测" },
  { id: "safety_alert", label: "安全告警" },
  { id: "inventory", label: "库存" },
  { id: "operator_feedback", label: "操作员反馈" },
  { id: "custom", label: "自定义" },
] as const;

export type VisionApiEventTypeId = (typeof VISION_EVENT_TYPES)[number]["id"];

export const VISION_EVENT_TYPE_LABELS = VISION_EVENT_TYPES.map((t) => t.label);

export const DEFAULT_USE_CASE_DISPLAY_NAME = "你的用例";

export function resolveUseCaseDisplayName(name: string): string {
  return name.trim() || DEFAULT_USE_CASE_DISPLAY_NAME;
}

export const WIRE_UP_TABS = [
  { id: "workflow" as const, label: "工作流", icon: "fa-diagram-project" },
  { id: "api" as const, label: "API", icon: "fa-code" },
  { id: "edge" as const, label: "边缘设备", icon: "fa-server" },
] as const;

export type WireUpTabId = (typeof WIRE_UP_TABS)[number]["id"];

export const VISION_EVENTS_DOCS = {
  overview: "https://docs.roboflow.com/deploy/vision-events",
  createEventApi:
    "https://docs.roboflow.com/developer/rest-api/vision-events/create-a-vision-event",
  queryEvents: "https://docs.roboflow.com/deploy/vision-events/query-events",
} as const;

function eventDataForType(eventType: VisionApiEventTypeId): string {
  switch (eventType) {
    case "safety_alert":
      return '{ "severity": "high", "zone": "line-3" }';
    case "inventory":
      return '{ "sku": "SKU-001", "count": 42 }';
    case "operator_feedback":
      return '{ "rating": "good", "note": "clear image" }';
    case "custom":
      return '{ "payload": {} }';
    default:
      return '{ "result": "pass" }';
  }
}

export function buildVisionEventCurlSnippet(
  useCaseName: string,
  eventType: VisionApiEventTypeId,
): string {
  const ts = new Date().toISOString();
  const eventData = eventDataForType(eventType);
  const useCaseId = "YOUR_USE_CASE_ID";
  return `curl -X POST "https://api.wave.cloud/vision-events" \\
  -H "Authorization: Bearer YOUR_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "eventId": "a3f1c5e2-9b4d-4f6e-8b1a-2c7d8e9f0a1b",
    "eventType": "${eventType}",
    "useCaseId": "${useCaseId}",
    "useCaseName": "${useCaseName.replace(/"/g, '\\"')}",
    "timestamp": "${ts}",
    "eventData": ${eventData},
    "customMetadata": { "lot": "A-127" }
  }'

# eventId:        string, unique per use case (UUID recommended)
# useCaseId:      string (max 256 chars)
# timestamp:      ISO 8601, within the last year through tomorrow
# eventData:      shape depends on eventType (see API reference)`;
}
