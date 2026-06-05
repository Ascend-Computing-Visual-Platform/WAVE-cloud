/** Train / Valid / Test 比例展示条（版本向导与 Rebalance 对话框共用） */

export function SplitDisplay({
  trainCount,
  validCount,
  testCount,
}: {
  trainCount: number;
  validCount: number;
  testCount: number;
}) {
  const total = trainCount + validCount + testCount || 1;
  const trainPct = Math.round((trainCount / total) * 100);
  const validPct = Math.round((validCount / total) * 100);
  const testPct = Math.round((testCount / total) * 100);

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-3 items-center justify-between gap-3 px-2 text-sm md:gap-4 md:px-6">
        <div className="flex flex-col items-center gap-1.5">
          <div className="flex h-6 w-16 items-center gap-1.5 overflow-hidden rounded-md border-2 border-primary bg-primary/10 px-1.5 text-xs text-primary">
            <span className="fa fa-running" aria-hidden />
            <span className="font-bold">Train</span>
          </div>
          <span className="text-muted-foreground">
            {trainCount} ({trainPct}%)
          </span>
        </div>
        <div className="flex flex-col items-center gap-1.5">
          <div className="flex h-6 w-16 items-center gap-1.5 overflow-hidden rounded-md border-2 border-sky-600 bg-sky-100 px-1.5 text-xs text-sky-700 dark:border-sky-500 dark:bg-sky-950/40 dark:text-sky-300">
            <span className="fa fa-shield-check" aria-hidden />
            <span className="font-bold">Valid</span>
          </div>
          <span className="text-muted-foreground">
            {validCount} ({validPct}%)
          </span>
        </div>
        <div className="flex flex-col items-center gap-1.5">
          <div className="flex h-6 w-16 items-center gap-1.5 overflow-hidden rounded-md border-2 border-amber-600 bg-amber-100 px-1.5 text-xs text-yellow-700 dark:border-amber-500 dark:bg-amber-950/40 dark:text-amber-300">
            <span className="fa fa-vial" aria-hidden />
            <span className="font-bold">Test</span>
          </div>
          <span className="text-muted-foreground">
            {testCount} ({testPct}%)
          </span>
        </div>
      </div>
      <div className="m3-version-split-bar">
        <div
          className="m3-version-split-segment rounded-l-full bg-primary/25 ring-1 ring-inset ring-primary"
          style={{ width: `${trainPct}%` }}
        />
        <div
          className="m3-version-split-segment bg-sky-200 ring-1 ring-inset ring-sky-600 dark:bg-sky-900/50"
          style={{ width: `${validPct}%` }}
        />
        <div
          className="m3-version-split-segment rounded-r-full bg-amber-200 ring-1 ring-inset ring-amber-600 dark:bg-amber-900/50"
          style={{ width: `${testPct}%` }}
        />
      </div>
    </div>
  );
}
