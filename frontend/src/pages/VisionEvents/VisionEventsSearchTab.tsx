import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { notifyComingSoon } from "@/lib/uiFeedback";
import type { VisionUseCase } from "./visionEventsStorage";
import { VisionEventsChipFilter } from "./VisionEventsM3";
import { ve } from "./visionEventsM3Classes";

export function VisionEventsSearchTab({
  useCase,
  onSendEvents,
}: {
  useCase: VisionUseCase;
  onSendEvents: () => void;
}) {
  const eventCount = useCase.eventCount;
  const hasEvents = eventCount > 0;

  return (
    <div className={cn(ve.page, "w-full")}>
      <div
        className={cn(
          "flex shrink-0 flex-wrap items-center gap-3 border-b px-4 py-3 md:px-6",
          ve.outline,
        )}
      >
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          <VisionEventsChipFilter
            label="添加筛选"
            onClick={() => notifyComingSoon("事件筛选")}
          />
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="tonal"
            size="icon-sm"
            className="rounded-full text-muted-foreground"
            title="刷新事件"
            onClick={() => notifyComingSoon("刷新事件")}
          >
            <i className="far fa-arrows-rotate text-xs" aria-hidden />
          </Button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1">
        <aside
          className={cn(
            "flex h-full min-h-0 w-full max-w-[320px] shrink-0 flex-col border-r bg-card",
            ve.outline,
          )}
        >
          <div className={cn("shrink-0 border-b px-4 py-2", ve.outline)}>
            <span className={ve.label}>约 {eventCount} 条事件</span>
          </div>
          <div className="flex min-h-0 flex-1 flex-col">
            {hasEvents ? (
              <ul className="min-h-0 flex-1 overflow-y-auto p-2">
                <li
                  className={cn(
                    "rounded-[var(--radius-sm)] px-3 py-2 text-sm text-muted-foreground",
                    "hover:bg-[var(--state-hover)]",
                  )}
                >
                  事件列表待 API 对接
                </li>
              </ul>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center gap-3 px-4 py-8 text-center">
                <div className="flex size-12 items-center justify-center rounded-full bg-[var(--surface-container-high)]">
                  <i className="far fa-inbox text-xl text-muted-foreground/60" aria-hidden />
                </div>
                <p className={ve.titleSm}>尚无事件</p>
                <p className={cn("max-w-[280px]", ve.body)}>
                  向此用例发送事件后，它们会显示在左侧列表中。
                </p>
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  className="mt-1 h-auto gap-1 p-0 text-xs"
                  onClick={onSendEvents}
                >
                  <i className="far fa-plus text-[10px]" aria-hidden />
                  发送事件
                </Button>
              </div>
            )}
          </div>
        </aside>

        <div className="flex min-h-0 min-w-0 flex-1 items-center justify-center bg-background">
          <div className="flex flex-col items-center gap-3 px-6 text-center">
            <div className="flex size-12 items-center justify-center rounded-full bg-[var(--surface-container-high)]">
              <i className="far fa-hand-pointer text-xl text-muted-foreground/60" aria-hidden />
            </div>
            <p className={ve.body}>选择一条事件以查看详情</p>
          </div>
        </div>
      </div>
    </div>
  );
}
