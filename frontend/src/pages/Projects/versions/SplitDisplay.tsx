/** Train / Valid / Test 比例展示（版本向导与详情共用） */
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

function splitPct(count: number, total: number) {
  return total > 0 ? Math.round((count / total) * 100) : 0;
}

interface SplitColumn {
  key: string;
  label: string;
  icon: string;
  count: number;
  pct: number;
  badgeClass: string;
  barClass: string;
}

/** 计算标签位置：跳过 0% 的列，并对间距过小的标签做推挤防重叠 */
function resolveLabelPositions(columns: ReadonlyArray<SplitColumn>) {
  const MIN_GAP = 12; // 标签之间最小间距百分比
  const items: { col: SplitColumn; left: number }[] = [];

  // 1) 先算出每个非零列的理想中心位置
  let acc = 0;
  for (const col of columns) {
    if (col.pct <= 0) {
      acc += col.pct;
      continue;
    }
    items.push({ col, left: acc + col.pct / 2 });
    acc += col.pct;
  }

  // 2) 从左到右推挤：如果当前标签与前一个间距不足，就往右推
  for (let i = 1; i < items.length; i++) {
    const prev = items[i - 1]!;
    const curr = items[i]!;
    if (curr.left - prev.left < MIN_GAP) {
      curr.left = prev.left + MIN_GAP;
    }
  }

  // 3) 从右到左修正：如果最后一个被推出 100%，从右往左拉回来
  for (let i = items.length - 1; i > 0; i--) {
    const curr = items[i]!;
    const prev = items[i - 1]!;
    if (curr.left > 100) {
      curr.left = 100;
      if (curr.left - prev.left < MIN_GAP) {
        prev.left = curr.left - MIN_GAP;
      }
    }
  }

  return items;
}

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
  const trainPct = splitPct(trainCount, total);
  const validPct = splitPct(validCount, total);
  const testPct = splitPct(testCount, total);

  const columns = [
    {
      key: "train",
      label: "Train",
      icon: "fa fa-running",
      count: trainCount,
      pct: trainPct,
      badgeClass: "bg-violet-500/20 text-violet-300",
      barClass: "bg-violet-500",
    },
    {
      key: "valid",
      label: "Valid",
      icon: "fa fa-shield-halved",
      count: validCount,
      pct: validPct,
      badgeClass: "bg-sky-500/20 text-sky-300",
      barClass: "bg-sky-400",
    },
    {
      key: "test",
      label: "Test",
      icon: "fa fa-vial",
      count: testCount,
      pct: testPct,
      badgeClass: "bg-amber-500/20 text-amber-300",
      barClass: "bg-amber-400",
    },
  ] as const;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex h-2 w-full overflow-hidden rounded-full bg-muted/40">
        {columns.map((col) =>
          col.pct > 0 ? (
            <div
              key={col.key}
              className={cn("h-full min-w-0 transition-[width] duration-200", col.barClass)}
              style={{ width: `${col.pct}%` }}
            />
          ) : null,
        )}
      </div>
      <div className="relative h-14 w-full">
        {resolveLabelPositions(columns).map((item) => (
          <div
            key={item.col.key}
            className="absolute top-0 flex -translate-x-1/2 flex-col items-center gap-1.5 whitespace-nowrap"
            style={{ left: `${item.left}%` }}
          >
            <span
              className={cn(
                "inline-flex h-6 items-center gap-1.5 rounded-full px-2 text-xs font-bold",
                item.col.badgeClass,
              )}
            >
              <span className={item.col.icon} aria-hidden />
              {item.col.label}
            </span>
            <span className="text-xs text-muted-foreground">
              {item.col.count} ({item.col.pct}%)
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function SplitStatCards({
  trainCount,
  validCount,
  testCount,
}: {
  trainCount: number;
  validCount: number;
  testCount: number;
}) {
  const total = trainCount + validCount + testCount || 1;

  const items = [
    { label: "训练集", count: trainCount, badge: "bg-yellow-500 text-white dark:bg-yellow-600" },
    { label: "验证集", count: validCount, badge: "bg-sky-400 text-white dark:bg-sky-500" },
    { label: "测试集", count: testCount, badge: "bg-purple-400 text-white dark:bg-purple-500" },
  ] as const;

  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
      {items.map((item) => {
        const pct = splitPct(item.count, total);
        return (
          <Card key={item.label} className="gap-3 p-3 shadow-none" padding={false}>
            <CardContent className="flex flex-col gap-3">
              <div className="flex w-full items-center justify-between">
                <span className="text-xs font-semibold uppercase text-muted-foreground">{item.label}</span>
                <Badge className={cn("font-mono text-xs font-bold", item.badge)}>{pct}%</Badge>
              </div>
              <div className="flex gap-2 text-base text-muted-foreground">
                <span className="font-semibold text-foreground">{item.count}</span>
                <span>张图片</span>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
