import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { VISION_FEATURES } from "./visionEventsData";
import { VisionEventsPreview, VisionFeatureList } from "./VisionEventsIntro";
import { VisionEventsSetupDialog } from "./VisionEventsSetupDialog";

export function VisionEventsPage() {
  const [setupOpen, setSetupOpen] = useState(false);
  const [activeFeature, setActiveFeature] = useState(VISION_FEATURES[1]!.id);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setActiveFeature((current) => {
        const idx = VISION_FEATURES.findIndex((f) => f.id === current);
        const next = VISION_FEATURES[(idx + 1) % VISION_FEATURES.length]!;
        return next.id;
      });
    }, 5000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div className="relative flex h-full min-h-0 flex-col overflow-hidden">
      <div className="home-page-gradient pointer-events-none absolute inset-0 z-0 opacity-90" aria-hidden />
      <div className="relative z-10 min-h-0 flex-1 overflow-y-auto">
        <div className="flex min-h-full items-center justify-center p-4 md:p-6 lg:w-full lg:p-8">
          <div className="flex w-full max-w-6xl flex-col items-center gap-6 lg:gap-8">
            <div className="flex flex-col items-center gap-2 text-center">
              <h1 className="text-3xl font-semibold text-foreground">视觉事件</h1>
              <p className="text-base text-foreground">
                将模型预测转化为洞察。
                <a
                  href="https://docs.roboflow.com/deploy/vision-events"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ml-1 text-primary underline-offset-4 hover:underline"
                >
                  了解更多
                </a>
              </p>
            </div>

            <div className="flex w-full max-w-[362px] flex-col-reverse overflow-hidden rounded-[var(--radius-md)] border border-primary/30 bg-card lg:max-w-none lg:flex-row">
              <div className="flex flex-col justify-center gap-4 p-6 lg:px-6 lg:py-8 lg:pr-10 xl:justify-between xl:gap-5 xl:py-12 xl:pl-12 xl:pr-16">
                <VisionFeatureList activeId={activeFeature} onSelect={setActiveFeature} />
              </div>
              <div className="w-full flex-none border-b border-primary/30 lg:w-[460px] lg:border-b-0 lg:border-l">
                <VisionEventsPreview />
              </div>
            </div>

            <Button className="gap-2" onClick={() => setSetupOpen(true)}>
              <i className="far fa-plus text-xs" aria-hidden />
              设置视觉事件
            </Button>
          </div>
        </div>
      </div>

      <VisionEventsSetupDialog open={setupOpen} onOpenChange={setSetupOpen} />
    </div>
  );
}
