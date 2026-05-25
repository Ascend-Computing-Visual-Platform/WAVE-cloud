import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { notifyComingSoon } from "@/lib/uiFeedback";
import type { VisionUseCase } from "./visionEventsStorage";
import { VisionEventsWireUpTabs } from "./VisionEventsWireUp";
import { VisionEventsSearchTab } from "./VisionEventsSearchTab";
import {
  VisionEventsDetailBreadcrumb,
  VisionEventsStatusBanner,
  VisionEventsTabs,
} from "./VisionEventsM3";
import { VISION_EVENTS_DOCS } from "./visionEventsConfig";
import { ve } from "./visionEventsM3Classes";

type DetailTab = "overview" | "search";

const PAGE_TABS: Array<{ id: DetailTab; label: string; icon: string }> = [
  { id: "overview", label: "概览", icon: "fa-chart-column" },
  { id: "search", label: "搜索", icon: "fa-magnifying-glass" },
];

export function VisionEventsUseCaseDetail({ useCase }: { useCase: VisionUseCase }) {
  const navigate = useNavigate();
  const [tab, setTab] = useState<DetailTab>("overview");
  const waitingForEvents = useCase.eventCount === 0;

  const searchActions =
    tab === "search" ? (
      <>
        <Button variant="outline" size="sm" className="gap-2 rounded-full" asChild>
          <a
            href={VISION_EVENTS_DOCS.createEventApi}
            target="_blank"
            rel="noopener noreferrer"
            title="Vision Events API 参考"
          >
            <i className="far fa-code text-xs" aria-hidden />
            API 参考
          </a>
        </Button>
        <Button variant="outline" size="sm" className="gap-2 rounded-full" asChild>
          <a
            href={VISION_EVENTS_DOCS.queryEvents}
            target="_blank"
            rel="noopener noreferrer"
            title="查询事件文档"
          >
            <i className="far fa-book text-xs" aria-hidden />
            文档
          </a>
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="gap-2 rounded-full"
          onClick={() => notifyComingSoon("添加训练图片")}
        >
          <i className="far fa-bullseye-arrow text-xs" aria-hidden />
          添加训练图片
        </Button>
      </>
    ) : undefined;

  return (
    <div className={cn(ve.page, "w-full")}>
      <div className={ve.header}>
        <div className="px-4 md:px-6">
          <VisionEventsDetailBreadcrumb
            useCaseName={useCase.name}
            onBack={() => { void navigate("/vision-events"); }}
            actions={searchActions}
          />
        </div>
        <VisionEventsTabs
          tabs={PAGE_TABS}
          active={tab}
          onChange={(id) => setTab(id)}
          variant="underline"
          className="px-4 md:px-6"
        />
      </div>

      <div
        className={cn(
          "min-h-0 flex-1 bg-background",
          tab === "overview" ? ve.scroll : "flex flex-col overflow-hidden",
        )}
      >
        {tab === "overview" ? (
          <div className="flex w-full justify-center p-4 md:p-6">
            <div className={ve.narrow}>
              {waitingForEvents ? (
                <VisionEventsStatusBanner>
                  <i
                    className="far fa-spinner-third fa-spin text-sm text-primary"
                    aria-hidden
                  />
                  <span className={ve.body}>
                    正在监听来自{" "}
                    <span className="font-medium text-foreground">{useCase.name}</span>{" "}
                    的事件…
                  </span>
                </VisionEventsStatusBanner>
              ) : null}

              {waitingForEvents ? (
                <VisionEventsWireUpTabs
                  useCaseName={useCase.name}
                  header={
                    <div className="flex flex-col gap-1.5">
                      <h2 className={ve.titleSm}>
                        发送第一个事件到{" "}
                        <span className="text-primary">{useCase.name}</span>
                      </h2>
                      <p className={ve.body}>
                        按下方方式接入，也可随时从用例菜单返回此处。
                      </p>
                    </div>
                  }
                />
              ) : (
                <>
                  <div className="flex flex-col gap-1.5">
                    <h2 className={ve.titleSm}>用例概览</h2>
                    <p className={ve.body}>已收到 {useCase.eventCount} 条事件。</p>
                  </div>
                  <div className={cn(ve.panel, "p-4")}>
                    <p className={ve.body}>
                      事件时间线将在后端接入后展示。
                      <button
                        type="button"
                        className={cn("ml-1", ve.link)}
                        onClick={() => setTab("search")}
                      >
                        在搜索中查看
                      </button>
                    </p>
                  </div>
                </>
              )}
            </div>
          </div>
        ) : (
          <VisionEventsSearchTab
            useCase={useCase}
            onSendEvents={() => setTab("overview")}
          />
        )}
      </div>
    </div>
  );
}
