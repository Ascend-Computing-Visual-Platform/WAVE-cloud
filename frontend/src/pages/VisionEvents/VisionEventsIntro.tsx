import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { VISION_FEATURES } from "./visionEventsConfig";

export function VisionEventsPreview() {
  return (
    <div className="relative flex min-h-[280px] flex-1 items-center justify-center overflow-hidden rounded-[var(--radius-md)] bg-primary/10 p-4 lg:min-h-[360px]">
      <div className="absolute inset-0 opacity-60" aria-hidden>
        <div className="absolute left-4 top-8 w-24 rounded-md bg-muted/80 p-2 shadow-none lg:w-32">
          <p className="text-[10px] font-medium text-muted-foreground">按位置</p>
          <div className="mt-1 h-8 rounded bg-primary/10" />
        </div>
        <div className="absolute left-28 top-6 w-32 rounded-md bg-muted/80 p-2 shadow-none lg:left-36 lg:w-44">
          <p className="text-[10px] font-medium text-muted-foreground">按结果</p>
          <div className="mt-1 flex gap-1">
            <span className="h-2 flex-1 rounded-full bg-primary/30" />
            <span className="h-2 flex-1 rounded-full bg-muted" />
          </div>
        </div>
      </div>
      <div className="relative z-10 w-full max-w-sm space-y-2 pt-16">
        {["产线 QC · 通过", "仓库入口 · 检测到人", "停车场 · 车辆停留"].map((label) => (
          <div
            key={label}
            className="flex items-center gap-3 rounded-md bg-background/90 px-3 py-2"
          >
            <div className="size-8 shrink-0 rounded bg-muted" aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium text-foreground">{label}</p>
              <p className="text-[10px] text-muted-foreground">刚刚</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function VisionFeatureList({
  activeId,
  onSelect,
}: {
  activeId: string;
  onSelect: (id: string) => void;
}) {
  const activeIndex = VISION_FEATURES.findIndex((f) => f.id === activeId);
  const activeFeature = VISION_FEATURES[activeIndex];

  const handlePrev = () => {
    const prevIndex = (activeIndex - 1 + VISION_FEATURES.length) % VISION_FEATURES.length;
    onSelect(VISION_FEATURES[prevIndex].id);
  };

  const handleNext = () => {
    const nextIndex = (activeIndex + 1) % VISION_FEATURES.length;
    onSelect(VISION_FEATURES[nextIndex].id);
  };

  return (
    <div className="flex flex-col gap-6">
      {/* 翻页控制 */}
      <div className="flex items-center justify-between gap-4">
        <Button
          type="button"
          variant="tonal"
          size="icon-sm"
          aria-label="上一个"
          onClick={handlePrev}
          className="shrink-0"
        >
          <i className="far fa-chevron-left" aria-hidden />
        </Button>

        {/* 页码指示器 */}
        <div className="flex justify-center gap-2">
          {VISION_FEATURES.map((f) => (
            <button
              key={f.id}
              type="button"
              aria-label={f.title}
              className={cn(
                "h-2 w-8 overflow-hidden rounded-full transition-all duration-300",
                activeId === f.id ? "bg-primary" : "bg-muted",
              )}
              onClick={() => onSelect(f.id)}
            />
          ))}
        </div>

        <Button
          type="button"
          variant="tonal"
          size="icon-sm"
          aria-label="下一个"
          onClick={handleNext}
          className="shrink-0"
        >
          <i className="far fa-chevron-right" aria-hidden />
        </Button>
      </div>

      {/* 当前特性内容 */}
      <div className="flex flex-col gap-3">
        <h3 className="text-xl font-medium text-foreground">
          {activeFeature.title}
        </h3>
        <p className="text-sm leading-relaxed text-muted-foreground">
          {activeFeature.description}
        </p>
      </div>
    </div>
  );
}
