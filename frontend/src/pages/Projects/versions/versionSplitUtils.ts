/** Train / Valid / Test 比例滑块与对话框共用的计数工具 */

export function pctFromCount(count: number, total: number): number {
  if (total <= 0) return 0;
  return (count / total) * 100;
}

export function snapCountFromPointer(rawPct: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((rawPct / 100) * total);
}

export function initialSplitCounts(
  totalImages: number,
  initialTrainPct: number,
  initialValidPct: number,
): { trainCount: number; validCount: number } {
  if (totalImages <= 0) return { trainCount: 0, validCount: 0 };
  const trainCount = Math.max(
    1,
    Math.min(
      Math.round((initialTrainPct / 100) * totalImages),
      totalImages - 1,
    ),
  );
  const validCount = Math.max(
    0,
    Math.min(
      Math.round((initialValidPct / 100) * totalImages),
      totalImages - trainCount - 1,
    ),
  );
  return { trainCount, validCount };
}
