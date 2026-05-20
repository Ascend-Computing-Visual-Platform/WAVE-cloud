<<<<<<< Updated upstream
import { Link } from "react-router-dom";
import { Card } from "@/components/ui/Card";
import { Chip } from "@/components/ui/Chip";
import { PageContainer } from "@/components/ui/PageContainer";
import { PageHeader } from "@/components/ui/PageHeader";

const MOCK = [
  { id: "1", name: "COCO 子集", tasks: 120, type: "detection" },
  { id: "2", name: "工业缺陷", tasks: 45, type: "classification" },
];

export function UniversePage() {
  return (
    <PageContainer>
      <PageHeader
        title="Universe"
        description="浏览公开数据集与预训练模型"
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {MOCK.map((item) => (
          <Link key={item.id} to={`/universe/${item.id}`}>
            <Card className="hover:shadow-md">
              <div className="mb-2 h-24 rounded-lg bg-gradient-to-br from-violet-50 to-gray-100" />
              <h3 className="font-medium text-gray-900">{item.name}</h3>
              <div className="mt-2 flex gap-2">
                <Chip>{item.type}</Chip>
                <span className="text-xs text-gray-500">{item.tasks} 任务</span>
              </div>
            </Card>
          </Link>
        ))}
      </div>
    </PageContainer>
=======
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Skeleton } from "@/components/ui/Skeleton";
import { UNIVERSE_ITEMS, filterUniverse } from "@/mocks/universe";

const TASK_TYPES = ["", "Object Detection", "Segmentation", "Classification"];

export function UniversePage() {
  const [q, setQ] = useState("");
  const [taskType, setTaskType] = useState("");
  const [tag, setTag] = useState("");

  const items = useMemo(
    () => filterUniverse(UNIVERSE_ITEMS, q, taskType, tag),
    [q, taskType, tag],
  );

  return (
    <div>
      <h1 className="text-2xl font-semibold text-[var(--color-text)]">Universe</h1>
      <p className="mt-1 text-sm text-[var(--color-text-muted)]">探索开源数据集与模型</p>
      <div className="mt-6 flex flex-wrap gap-3">
        <input
          className="min-w-[200px] flex-1 rounded-[var(--radius-sm)] border border-[var(--color-border)] px-3 py-2 text-sm"
          placeholder="搜索关键词…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <select
          className="rounded-[var(--radius-sm)] border border-[var(--color-border)] px-3 py-2 text-sm"
          value={taskType}
          onChange={(e) => setTaskType(e.target.value)}
        >
          {TASK_TYPES.map((t) => (
            <option key={t} value={t}>
              {t || "全部任务类型"}
            </option>
          ))}
        </select>
        <input
          className="rounded-[var(--radius-sm)] border border-[var(--color-border)] px-3 py-2 text-sm"
          placeholder="标签过滤"
          value={tag}
          onChange={(e) => setTag(e.target.value)}
        />
      </div>
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => (
          <Link
            key={item.id}
            to={`/universe/${item.id}`}
            className="overflow-hidden rounded-[var(--radius-md)] border border-[var(--color-border)] bg-white shadow-sm transition hover:border-[var(--color-brand)]"
          >
            <img src={item.thumbnail} alt="" className="h-40 w-full object-cover" />
            <div className="p-4">
              <h3 className="font-medium text-[var(--color-text)]">{item.name}</h3>
              <p className="mt-1 text-xs text-[var(--color-brand)]">{item.task_type}</p>
              <p className="mt-2 line-clamp-2 text-sm text-[var(--color-text-muted)]">
                {item.description}
              </p>
              <div className="mt-3 flex gap-4 text-xs text-[var(--color-text-muted)]">
                <span>★ {item.stars.toLocaleString()}</span>
                <span>↓ {item.downloads.toLocaleString()}</span>
              </div>
            </div>
          </Link>
        ))}
      </div>
      {items.length === 0 && (
        <div className="mt-8 space-y-2">
          <Skeleton className="h-32 w-full" />
          <p className="text-sm text-[var(--color-text-muted)]">无匹配项目</p>
        </div>
      )}
    </div>
>>>>>>> Stashed changes
  );
}
