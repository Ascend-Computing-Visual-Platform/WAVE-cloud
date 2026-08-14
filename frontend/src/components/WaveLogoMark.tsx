import { cn } from "@/lib/utils";

const WAVE_MARK_VIEW_BOX = "215 237 592 336";

export function WaveLogoMark({ className }: { className?: string }) {
  return (
    <>
      <svg
        viewBox={WAVE_MARK_VIEW_BOX}
        className={cn("block overflow-hidden dark:hidden", className)}
        aria-hidden="true"
        focusable="false"
      >
        <image href="/wave.png" width="1024" height="1024" />
      </svg>
      <svg
        viewBox={WAVE_MARK_VIEW_BOX}
        className={cn("hidden overflow-hidden dark:block", className)}
        aria-hidden="true"
        focusable="false"
      >
        <image href="/wave_dark.png" width="1024" height="1024" />
      </svg>
    </>
  );
}
