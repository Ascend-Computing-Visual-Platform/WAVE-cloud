import { useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { notifyComingSoon } from "@/lib/uiFeedback";
import { VisionEventsSegmentedTabs } from "./VisionEventsM3";
import { ve } from "./visionEventsM3Classes";

const SEND_TABS = [
  { id: "workflow" as const, label: "工作流", icon: "fa-diagram-project" },
  { id: "api" as const, label: "API", icon: "fa-code" },
  { id: "edge" as const, label: "边缘设备", icon: "fa-server" },
] as const;

const WORKFLOW_EVENT_TYPES = [
  "质量检测",
  "安全告警",
  "库存",
  "操作员反馈",
  "自定义",
] as const;

const API_EVENT_TYPES = [
  { id: "quality_check", label: "质量检测" },
  { id: "safety_alert", label: "安全告警" },
  { id: "inventory", label: "库存" },
  { id: "operator_feedback", label: "操作员反馈" },
  { id: "custom", label: "自定义" },
] as const;

type ApiEventTypeId = (typeof API_EVENT_TYPES)[number]["id"];

function VisionEventsBlockPreview({ useCaseName }: { useCaseName: string }) {
  return (
    <div
      className="relative overflow-hidden rounded-[var(--radius-md)] border border-[var(--outline-variant)] bg-[var(--surface-container-high)] px-4 py-5"
      style={{
        backgroundImage:
          "radial-gradient(color-mix(in srgb, var(--border) 80%, transparent) 1px, transparent 1px)",
        backgroundSize: "12px 12px",
      }}
    >
      <div className="relative mx-auto flex max-w-[240px] flex-col items-stretch">
        <div className="relative h-0">
          <div
            className="absolute left-1/2 top-0 z-10 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[var(--outline-variant)] bg-card"
            aria-hidden
          />
        </div>
        <div className="flex overflow-hidden rounded-[var(--radius-md)] border border-[var(--outline-variant)] bg-card shadow-none">
          <div className="w-1 flex-none bg-primary" aria-hidden />
          <div className="flex flex-1 flex-col gap-3 p-3">
            <div className="flex items-center gap-2.5">
              <div className="flex size-7 flex-none items-center justify-center rounded-[var(--radius-sm)] bg-primary/10 text-primary">
                <i className="far fa-eye text-[12px]" aria-hidden />
              </div>
              <div className="flex min-w-0 flex-col">
                <span className="truncate text-[9px] uppercase tracking-wide text-muted-foreground">
                  WAVE Vision Events
                </span>
                <span className="truncate text-[11px] font-semibold text-foreground">
                  wave_vision_events
                </span>
              </div>
            </div>
            <div className="flex flex-col gap-1">
              <div className="text-[10px] font-semibold text-foreground">
                事件类型 <span className="text-primary">*</span>
              </div>
              <div className="text-[9px] leading-tight text-muted-foreground">
                要创建的视觉事件类型。
              </div>
              <div className="flex items-center justify-between rounded-[var(--radius-sm)] border border-[var(--outline-variant)] bg-card px-2 py-1 text-[10px] text-foreground">
                <span className="truncate">{WORKFLOW_EVENT_TYPES[0]}</span>
                <i className="far fa-chevron-up text-[8px] text-muted-foreground" aria-hidden />
              </div>
              <ul className="overflow-hidden rounded-[var(--radius-sm)] border border-[var(--outline-variant)] bg-card shadow-none">
                {WORKFLOW_EVENT_TYPES.map((label, i) => (
                  <li
                    key={label}
                    className={cn(
                      "px-2 py-1 text-[10px]",
                      i === 0
                        ? "bg-primary/10 font-medium text-primary"
                        : "text-foreground",
                    )}
                  >
                    {label}
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex flex-col gap-1">
              <div className="text-[10px] font-semibold text-foreground">
                用例 <span className="text-primary">*</span>
              </div>
              <div className="text-[9px] leading-tight text-muted-foreground">
                与此事件关联的用例。
              </div>
              <div className="flex items-center justify-between rounded-[var(--radius-sm)] border border-[var(--outline-variant)] bg-card px-2 py-1 text-[10px] text-foreground">
                <span className="truncate">{useCaseName}</span>
                <i className="far fa-chevron-down text-[8px] text-muted-foreground" aria-hidden />
              </div>
            </div>
          </div>
        </div>
        <div className="relative h-0">
          <div
            className="absolute left-1/2 top-0 z-10 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[var(--outline-variant)] bg-card"
            aria-hidden
          />
        </div>
      </div>
    </div>
  );
}

function workflowGuideSteps(useCaseName: string) {
  return [
    "打开你的某个工作流。",
    <>
      在模块库中搜索 <span className="font-medium">WAVE Vision Events</span> 并拖入画布。
    </>,
    <>
      选择 <span className="font-medium">事件类型</span>，将{" "}
      <span className="font-medium">用例</span> 设为{" "}
      <span className="font-medium text-foreground">{useCaseName}</span>，再填写该类型所需的字段。
    </>,
  ] as const;
}

function eventDataForType(eventType: ApiEventTypeId): string {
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

function buildCurlSnippet(useCaseName: string, eventType: ApiEventTypeId): string {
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

function GuideStepList({ steps }: { steps: readonly ReactNode[] }) {
  return (
    <ol className="flex flex-col gap-2 pt-0.5">
      {steps.map((text, i) => (
        <li key={i} className="flex gap-3">
          <span className={ve.stepBadge} aria-hidden>
            {i + 1}
          </span>
          <div className={cn("flex-1", ve.body)}>{text}</div>
        </li>
      ))}
    </ol>
  );
}

function VisionEventsApiTab({ useCaseName }: { useCaseName: string }) {
  const [eventType, setEventType] = useState<ApiEventTypeId>("quality_check");
  const curl = useMemo(() => buildCurlSnippet(useCaseName, eventType), [useCaseName, eventType]);

  async function onCopyCurl() {
    try {
      await navigator.clipboard.writeText(curl);
      toast.success("已复制到剪贴板");
    } catch {
      toast.error("复制失败");
    }
  }

  return (
    <div
      role="tabpanel"
      className="flex flex-col gap-4 rounded-[var(--radius-md)] bg-[var(--surface-container-high)] p-4"
    >
      <p className={ve.bodyEmphasis}>
        通过代码向 <span className="font-medium">{useCaseName}</span> POST 事件。选择事件类型以查看对应载荷结构。
      </p>
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className={cn("flex items-center gap-1", ve.label)}>
            事件类型
            <i
              className="far fa-circle-info cursor-help text-[10px] text-muted-foreground/80 hover:text-foreground"
              title="不同事件类型对应不同的 eventData 字段"
              aria-hidden
            />
          </span>
          <div
            role="radiogroup"
            aria-label="事件类型"
            className="flex flex-wrap items-center gap-1"
          >
            {API_EVENT_TYPES.map((t) => {
              const selected = eventType === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  className={cn(
                    "cursor-pointer rounded-full px-2 py-0.5 text-[10px] font-medium transition-colors",
                    selected
                      ? "bg-primary text-primary-foreground shadow-none"
                      : "bg-[var(--surface-container-highest)] text-muted-foreground hover:bg-[var(--state-hover)] hover:text-foreground",
                  )}
                  onClick={() => setEventType(t.id)}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>
        <div className="relative">
          <pre className="overflow-x-auto rounded-[var(--radius-md)] border border-[var(--outline-variant)] bg-[var(--surface-container-highest)] pb-3 pl-3 pr-16 pt-8 text-[11px] leading-relaxed text-foreground">
            <code className="font-mono whitespace-pre">{curl}</code>
          </pre>
          <span className="absolute left-3 top-2 rounded-[var(--radius-sm)] bg-[var(--surface-container-high)] px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-wide text-muted-foreground">
            bash
          </span>
          <div className="absolute right-2 top-2">
            <Button
              type="button"
              variant="tonal"
              size="xs"
              className="h-7 gap-1 shadow-none"
              onClick={() => void onCopyCurl()}
            >
              <i className="far fa-copy text-[10px]" aria-hidden />
              复制
            </Button>
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className={ve.link}
          onClick={() => notifyComingSoon("工作区 API Key")}
        >
          复制 API Key
        </button>
        <a
          href="https://docs.roboflow.com/developer/rest-api/vision-events/create-a-vision-event"
          target="_blank"
          rel="noopener noreferrer"
          className={ve.link}
        >
          完整 API 参考
        </a>
      </div>
    </div>
  );
}

function VisionEventsEdgeTab({ useCaseName }: { useCaseName: string }) {
  const steps = [
    "添加设备，或等设备上线后再配置。",
    <>
      进入 <span className="font-medium">Configuration</span> →{" "}
      <span className="font-medium">Additional Services</span> →{" "}
      <span className="font-medium">Event Store</span> →{" "}
      <span className="font-medium">Configure</span>。
    </>,
    <>
      开启 <span className="font-medium">Enable Vision Events Backup</span>，在出现的用例下拉框中选择{" "}
      <span className="font-medium text-foreground">{useCaseName}</span>。
    </>,
  ] as const;

  return (
    <div
      role="tabpanel"
      className="flex flex-col gap-4 rounded-[var(--radius-md)] bg-[var(--surface-container-high)] p-4"
    >
      <p className={ve.bodyEmphasis}>
        将边缘设备的事件存储备份到 <span className="font-medium">{useCaseName}</span>
        。事件会自动同步到云端。
      </p>
      <GuideStepList steps={steps} />
      <button
        type="button"
        className={cn("self-start", ve.link)}
        onClick={() => notifyComingSoon("边缘设备")}
      >
        打开边缘设备
      </button>
    </div>
  );
}

/** 工作流 / API / 边缘设备 接入 Tab 面板（向导与用例详情页共用） */
export function VisionEventsWireUpTabs({ useCaseName }: { useCaseName: string }) {
  const [tab, setTab] = useState<(typeof SEND_TABS)[number]["id"]>("workflow");
  const displayName = useCaseName.trim() || "你的用例";

  return (
    <div className={cn(ve.card, "flex flex-col gap-4 p-4")}>
      <VisionEventsSegmentedTabs
        tabs={SEND_TABS}
        active={tab}
        onChange={(id) => setTab(id)}
      />

      {tab === "workflow" && (
        <div role="tabpanel" className="flex flex-col gap-4">
          <p className={ve.bodyEmphasis}>
            将 <span className="font-medium">WAVE Vision Events</span> 模块放入工作流。每次运行都会写入事件，无需编写代码。
          </p>
          <div className="flex flex-col items-stretch gap-6 lg:flex-row lg:gap-8">
            <div className="w-full flex-none lg:w-1/2">
              <VisionEventsBlockPreview useCaseName={displayName} />
            </div>
            <ol className="flex min-w-0 flex-1 flex-col justify-center gap-6 lg:gap-8">
              {workflowGuideSteps(displayName).map((text, i) => (
                <li key={i} className="flex gap-3">
                  <span className={ve.stepBadge} aria-hidden>
                    {i + 1}
                  </span>
                  <div className={cn("flex-1", ve.body)}>{text}</div>
                </li>
              ))}
            </ol>
          </div>
          <Link to="/workflows" className={cn("self-start", ve.link)}>
            打开工作流
          </Link>
        </div>
      )}

      {tab === "api" && <VisionEventsApiTab useCaseName={displayName} />}
      {tab === "edge" && <VisionEventsEdgeTab useCaseName={displayName} />}
    </div>
  );
}

export function VisionEventsSendEventsStep({ useCaseName }: { useCaseName: string }) {
  const displayName = useCaseName.trim() || "你的用例";

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h3 className={ve.titleSm}>
          向 <span className="text-primary">{displayName}</span> 发送事件
        </h3>
        <p className={ve.body}>
          {displayName} 已就绪。现在即可接入，也可稍后从用例菜单返回继续配置。
        </p>
      </div>
      <VisionEventsWireUpTabs useCaseName={useCaseName} />
    </div>
  );
}
