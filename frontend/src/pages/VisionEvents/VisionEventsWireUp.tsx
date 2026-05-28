import { useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { notifyComingSoon } from "@/lib/uiFeedback";
import {
  VisionEventsGuideSteps,
  VisionEventsTabs,
  VisionEventsWireUpPanel,
} from "./VisionEventsM3";
import {
  buildVisionEventCurlSnippet,
  resolveUseCaseDisplayName,
  VISION_EVENT_TYPES,
  VISION_EVENT_TYPE_LABELS,
  VISION_EVENTS_DOCS,
  WIRE_UP_TABS,
  type VisionApiEventTypeId,
  type WireUpTabId,
} from "./visionEventsConfig";
import { ve } from "./visionEventsUiClasses";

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
                <span className="truncate">{VISION_EVENT_TYPE_LABELS[0]}</span>
                <i className="far fa-chevron-up text-[8px] text-muted-foreground" aria-hidden />
              </div>
              <ul className="overflow-hidden rounded-[var(--radius-sm)] border border-[var(--outline-variant)] bg-card shadow-none">
                {VISION_EVENT_TYPE_LABELS.map((label, i) => (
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

function VisionEventsApiTab({ useCaseName }: { useCaseName: string }) {
  const [eventType, setEventType] = useState<VisionApiEventTypeId>("quality_check");
  const curl = useMemo(
    () => buildVisionEventCurlSnippet(useCaseName, eventType),
    [useCaseName, eventType],
  );

  async function onCopyCurl() {
    try {
      await navigator.clipboard.writeText(curl);
      toast.success("已复制到剪贴板");
    } catch {
      toast.error("复制失败");
    }
  }

  return (
    <VisionEventsWireUpPanel>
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
            {VISION_EVENT_TYPES.map((t) => {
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
          href={VISION_EVENTS_DOCS.createEventApi}
          target="_blank"
          rel="noopener noreferrer"
          className={ve.link}
        >
          完整 API 参考
        </a>
      </div>
    </VisionEventsWireUpPanel>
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
    <VisionEventsWireUpPanel>
      <p className={ve.bodyEmphasis}>
        将边缘设备的事件存储备份到 <span className="font-medium">{useCaseName}</span>
        。事件会自动同步到云端。
      </p>
      <VisionEventsGuideSteps steps={steps} />
      <button
        type="button"
        className={cn("self-start", ve.link)}
        onClick={() => notifyComingSoon("边缘设备")}
      >
        打开边缘设备
      </button>
    </VisionEventsWireUpPanel>
  );
}

/** 工作流 / API / 边缘设备 接入 Tab 面板（向导与用例详情页共用） */
export function VisionEventsWireUpTabs({
  useCaseName,
  header,
}: {
  useCaseName: string;
  header?: ReactNode;
}) {
  const [tab, setTab] = useState<WireUpTabId>("workflow");
  const displayName = resolveUseCaseDisplayName(useCaseName);

  return (
    <div className="flex flex-col gap-4">
      {header}
      <div className={cn(ve.card, "flex flex-col gap-4 p-4")}>
        <VisionEventsTabs
          tabs={WIRE_UP_TABS}
          active={tab}
          onChange={(id) => setTab(id)}
          variant="segmented"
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
              <div className="flex min-w-0 flex-1 flex-col justify-center">
                <VisionEventsGuideSteps
                  steps={workflowGuideSteps(displayName)}
                  className="gap-6 lg:gap-8"
                />
              </div>
            </div>
            <Link to="/workflows" className={cn("self-start", ve.link)}>
              打开工作流
            </Link>
          </div>
        )}

        {tab === "api" && <VisionEventsApiTab useCaseName={displayName} />}
        {tab === "edge" && <VisionEventsEdgeTab useCaseName={displayName} />}
      </div>
    </div>
  );
}
