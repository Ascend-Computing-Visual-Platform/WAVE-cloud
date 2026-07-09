import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { VISION_FEATURES } from "./visionEventsConfig";

export function VisionFilterDecoration() {
  const { t } = useTranslation("visionEvents");
  return (
    <div className="flex items-start gap-3 opacity-60" aria-hidden>
      <div className="mt-2 w-24 shrink-0 rounded-md bg-muted/80 p-2 shadow-none lg:w-32">
        <p className="text-[10px] font-medium text-muted-foreground">{t("intro.filterByLocation")}</p>
        <div className="mt-1 h-8 rounded bg-primary/10" />
      </div>
      <div className="w-32 shrink-0 rounded-md bg-muted/80 p-2 shadow-none lg:w-44">
        <p className="text-[10px] font-medium text-muted-foreground">{t("intro.filterByResult")}</p>
        <div className="mt-1 flex gap-1">
          <span className="h-2 flex-1 rounded-full bg-primary/30" />
          <span className="h-2 flex-1 rounded-full bg-muted" />
        </div>
      </div>
    </div>
  );
}

export function VisionEventsPreview({ className }: { className?: string }) {
  const { t } = useTranslation("visionEvents");
  const previewEvents = [
    t("animFind.events.lineQc"),
    t("animFind.events.warehouse"),
    t("animFind.events.parking"),
  ];

  return (
    <div className={cn("bg-primary/10 px-4 py-4", className)}>
      <div className="mx-auto w-full max-w-sm space-y-2 lg:max-w-none">
        {previewEvents.map((label) => (
          <div
            key={label}
            className="flex items-center gap-3 rounded-md bg-background/90 px-3 py-2"
          >
            <div className="size-8 shrink-0 rounded bg-muted" aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium text-foreground">{label}</p>
              <p className="text-[10px] text-muted-foreground">{t("intro.justNow")}</p>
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
  const { t } = useTranslation("visionEvents");
  const activeIndex = VISION_FEATURES.findIndex((f) => f.id === activeId);
  const activeFeature = VISION_FEATURES[activeIndex]!;

  const handlePrev = () => {
    const prevIndex = (activeIndex - 1 + VISION_FEATURES.length) % VISION_FEATURES.length;
    onSelect(VISION_FEATURES[prevIndex]!.id);
  };

  const handleNext = () => {
    const nextIndex = (activeIndex + 1) % VISION_FEATURES.length;
    onSelect(VISION_FEATURES[nextIndex]!.id);
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between gap-4">
        <Button
          type="button"
          variant="tonal"
          size="icon-sm"
          aria-label={t("previous")}
          onClick={handlePrev}
          className="shrink-0"
        >
          <i className="far fa-chevron-left" aria-hidden />
        </Button>

        <div className="flex justify-center gap-2">
          {VISION_FEATURES.map((f) => (
            <button
              key={f.id}
              type="button"
              aria-label={t(`features.${f.id}.title`)}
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
          aria-label={t("next")}
          onClick={handleNext}
          className="shrink-0"
        >
          <i className="far fa-chevron-right" aria-hidden />
        </Button>
      </div>

      <div className="flex flex-col gap-3">
        <h3 className="text-xl font-medium text-foreground">
          {t(`features.${activeFeature.id}.title`)}
        </h3>
        <p className="text-sm leading-relaxed text-muted-foreground">
          {t(`features.${activeFeature.id}.description`)}
        </p>
      </div>
    </div>
  );
}
