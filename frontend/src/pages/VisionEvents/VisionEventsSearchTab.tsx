import { Button } from "@/components/ui/button";
import { EmptyStateHero } from "@/components/ui/empty-state";
import { cn } from "@/lib/utils";
import { notifyComingSoon } from "@/lib/uiFeedback";
import type { VisionUseCase } from "./visionEventsStorage";
import { VisionEventsChipFilter } from "./VisionEventsM3";
import { ve } from "./visionEventsUiClasses";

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
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        className={cn(
          "flex shrink-0 flex-wrap items-center gap-3 border-b px-4 py-3 md:px-6",
          ve.outline,
        )}
      >
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          <VisionEventsChipFilter
            label="????"
            onClick={() => notifyComingSoon("????")}
          />
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="tonal"
            size="icon-sm"
            className="rounded-full text-muted-foreground"
            title="????"
            onClick={() => notifyComingSoon("????")}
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
            <span className={ve.label}>? {eventCount} ???</span>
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
                  ????? API ??
                </li>
              </ul>
            ) : (
              <EmptyStateHero
                icon="far fa-inbox"
                title="????"
                titleClassName={ve.titleSm}
                description="??????????????????????"
                descriptionClassName={ve.body}
                className="flex-1"
                action={
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    className="mt-1 h-auto gap-1 p-0 text-xs"
                    onClick={onSendEvents}
                  >
                    <i className="far fa-plus text-[10px]" aria-hidden />
                    ????
                  </Button>
                }
              />
            )}
          </div>
        </aside>

        <div className="flex min-h-0 min-w-0 flex-1 items-center justify-center bg-background">
          <EmptyStateHero
            icon="far fa-hand-pointer"
            title="???????????"
            titleClassName={ve.body}
            className="py-12"
          />
        </div>
      </div>
    </div>
  );
}
