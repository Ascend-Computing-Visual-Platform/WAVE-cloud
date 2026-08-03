import { useCallback, useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { pctFromCount, snapCountFromPointer } from "./versionSplitUtils";

export function RebalanceSlider({
  trainCount,
  validCount,
  totalImages,
  onChange,
}: {
  trainCount: number;
  validCount: number;
  totalImages: number;
  onChange: (trainCount: number, validCount: number) => void;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef<"train" | "valid" | null>(null);
  const countsRef = useRef({ train: trainCount, valid: validCount });
  const onChangeRef = useRef(onChange);

  useEffect(() => {
    countsRef.current = { train: trainCount, valid: validCount };
  }, [trainCount, validCount]);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  const testCount = Math.max(0, totalImages - trainCount - validCount);
  const trainPct = pctFromCount(trainCount, totalImages);
  const validPct = pctFromCount(validCount, totalImages);
  const testPct = pctFromCount(testCount, totalImages);
  const trainBoundaryPct = trainPct;
  const validBoundaryPct = pctFromCount(trainCount + validCount, totalImages);
  const handlesOverlap = totalImages > 0 && Math.abs(trainBoundaryPct - validBoundaryPct) < 0.5;

  const updateFromClientX = useCallback(
    (clientX: number, handle: "train" | "valid") => {
      const track = trackRef.current;
      if (!track || totalImages <= 0) return;
      const { train: currentTrain, valid: currentValid } = countsRef.current;
      const rect = track.getBoundingClientRect();
      if (rect.width <= 0) return;
      const x = clientX - rect.left;
      const rawPct = Math.max(0, Math.min(100, (x / rect.width) * 100));

      if (handle === "train") {
        const fixedTest = totalImages - currentTrain - currentValid;
        const snappedTrain = snapCountFromPointer(rawPct, totalImages);
        const minTrain = 1;
        const maxTrain = totalImages - fixedTest;
        const newTrain = Math.max(minTrain, Math.min(snappedTrain, maxTrain));
        const newValid = totalImages - newTrain - fixedTest;
        if (newTrain !== currentTrain || newValid !== currentValid) {
          countsRef.current = { train: newTrain, valid: newValid };
          onChangeRef.current(newTrain, newValid);
        }
      } else {
        const snappedBoundary = snapCountFromPointer(rawPct, totalImages);
        const minBoundary = currentTrain;
        const maxBoundary = totalImages - 1;
        const boundary = Math.max(minBoundary, Math.min(snappedBoundary, maxBoundary));
        const newValid = boundary - currentTrain;
        if (newValid !== currentValid) {
          countsRef.current = { train: currentTrain, valid: newValid };
          onChangeRef.current(currentTrain, newValid);
        }
      }
    },
    [totalImages],
  );

  const startDrag = useCallback(
    (handle: "train" | "valid") => (e: React.PointerEvent<HTMLDivElement>) => {
      if (totalImages <= 0) return;
      const track = trackRef.current;
      if (!track) return;

      e.preventDefault();
      e.stopPropagation();
      draggingRef.current = handle;
      track.setPointerCapture(e.pointerId);
      updateFromClientX(e.clientX, handle);

      const onMove = (ev: PointerEvent) => {
        if (!draggingRef.current) return;
        updateFromClientX(ev.clientX, draggingRef.current);
      };

      const onUp = (ev: PointerEvent) => {
        draggingRef.current = null;
        track.releasePointerCapture(ev.pointerId);
        track.removeEventListener("pointermove", onMove);
        track.removeEventListener("pointerup", onUp);
        track.removeEventListener("pointercancel", onUp);
      };

      track.addEventListener("pointermove", onMove);
      track.addEventListener("pointerup", onUp);
      track.addEventListener("pointercancel", onUp);
    },
    [totalImages, updateFromClientX],
  );

  const startOverlapDrag = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (totalImages <= 0) return;
      const track = trackRef.current;
      if (!track) return;

      e.preventDefault();
      e.stopPropagation();

      const startX = e.clientX;
      let determined = false;
      track.setPointerCapture(e.pointerId);

      const onMove = (ev: PointerEvent) => {
        if (determined) {
          if (!draggingRef.current) return;
          updateFromClientX(ev.clientX, draggingRef.current);
          return;
        }
        const dx = ev.clientX - startX;
        if (Math.abs(dx) > 3) {
          determined = true;
          draggingRef.current = dx < 0 ? "train" : "valid";
          updateFromClientX(ev.clientX, draggingRef.current);
        }
      };

      const onUp = (ev: PointerEvent) => {
        draggingRef.current = null;
        determined = false;
        track.releasePointerCapture(ev.pointerId);
        track.removeEventListener("pointermove", onMove);
        track.removeEventListener("pointerup", onUp);
        track.removeEventListener("pointercancel", onUp);
      };

      track.addEventListener("pointermove", onMove);
      track.addEventListener("pointerup", onUp);
      track.addEventListener("pointercancel", onUp);
    },
    [totalImages, updateFromClientX],
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="mt-4 grid w-full grid-cols-3 justify-center gap-8 px-4 font-semibold">
        <div className="flex flex-col items-center justify-center gap-1.5">
          <div className="flex h-6 w-16 items-center gap-1.5 overflow-hidden rounded-md border-2 border-primary bg-primary/10 px-1.5 text-xs text-primary">
            <span className="fa fa-running" aria-hidden />
            <span className="font-bold">Train</span>
          </div>
          <span className="text-sm text-primary">{trainPct.toFixed(1)}%</span>
          <span className="text-center text-xs font-normal text-muted-foreground">
            {trainCount} {trainCount === 1 ? "image" : "images"}
          </span>
        </div>
        <div className="flex flex-col items-center justify-center gap-1.5">
          <div className="flex h-6 w-16 items-center gap-1.5 overflow-hidden rounded-md border-2 border-sky-600 bg-sky-100 px-1.5 text-xs text-sky-700 dark:border-sky-500 dark:bg-sky-950/40 dark:text-sky-300">
            <span className="fa fa-shield-halved" aria-hidden />
            <span className="font-bold">Valid</span>
          </div>
          <span className="text-sm text-sky-600 dark:text-sky-400">{validPct.toFixed(1)}%</span>
          <span className="text-center text-xs font-normal text-muted-foreground">
            {validCount} {validCount === 1 ? "image" : "images"}
          </span>
        </div>
        <div className="flex flex-col items-center justify-center gap-1.5">
          <div className="flex h-6 w-16 items-center gap-1.5 overflow-hidden rounded-md border-2 border-amber-600 bg-amber-100 px-1.5 text-xs text-yellow-700 dark:border-amber-500 dark:bg-amber-950/40 dark:text-amber-300">
            <span className="fa fa-vial" aria-hidden />
            <span className="font-bold">Test</span>
          </div>
          <span className="text-sm text-amber-600 dark:text-amber-400">{testPct.toFixed(1)}%</span>
          <span className="text-center text-xs font-normal text-muted-foreground">
            {testCount} {testCount === 1 ? "image" : "images"}
          </span>
        </div>
      </div>

      <div ref={trackRef} className="relative w-full touch-none py-5 select-none">
        <div className="pointer-events-none absolute top-1/2 h-1.5 w-full -translate-y-1/2 rounded-full bg-(--surface-container-highest)" />
        <div
          className="pointer-events-none absolute top-1/2 h-1.5 -translate-y-1/2 rounded-l-full bg-primary"
          style={{ left: "0%", width: `${trainBoundaryPct}%` }}
        />
        <div
          className="pointer-events-none absolute top-1/2 h-1.5 -translate-y-1/2 bg-sky-400 dark:bg-sky-500"
          style={{ left: `${trainBoundaryPct}%`, width: `${validPct}%` }}
        />
        <div
          className="pointer-events-none absolute top-1/2 h-1.5 -translate-y-1/2 rounded-r-full bg-amber-400 dark:bg-amber-500"
          style={{ left: `${validBoundaryPct}%`, width: `${testPct}%` }}
        />
        <div
          role="slider"
          tabIndex={0}
          aria-label="Train split"
          aria-valuenow={trainCount}
          aria-valuemin={1}
          aria-valuemax={Math.max(1, totalImages - testCount)}
          onPointerDown={handlesOverlap ? undefined : startDrag("train")}
          className={cn(
            "absolute top-1/2 z-20 size-3 -translate-x-1/2 -translate-y-1/2 cursor-grab rounded-full border border-foreground bg-background shadow-sm active:cursor-grabbing",
            handlesOverlap && "pointer-events-none",
          )}
          style={{ left: `${trainBoundaryPct}%` }}
        />
        <div
          role="slider"
          tabIndex={0}
          aria-label="Valid split"
          aria-valuenow={validCount}
          aria-valuemin={0}
          aria-valuemax={Math.max(0, totalImages - trainCount - 1)}
          onPointerDown={handlesOverlap ? undefined : startDrag("valid")}
          className={cn(
            "absolute top-1/2 z-10 size-3 -translate-x-1/2 -translate-y-1/2 cursor-grab rounded-full border border-foreground bg-background shadow-sm active:cursor-grabbing",
            handlesOverlap && "pointer-events-none",
          )}
          style={{ left: `${validBoundaryPct}%` }}
        />
        {handlesOverlap ? (
          <div
            className="absolute top-1/2 z-30 size-6 -translate-x-1/2 -translate-y-1/2 cursor-grab active:cursor-grabbing"
            style={{ left: `${trainBoundaryPct}%` }}
            onPointerDown={startOverlapDrag}
          />
        ) : null}
      </div>
    </div>
  );
}
