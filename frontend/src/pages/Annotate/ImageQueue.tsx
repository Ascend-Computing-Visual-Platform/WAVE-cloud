import type { AnnotationTaskItem } from "@/types/api";

export function ImageQueue({
  tasks,
  imageId,
  statusFilter,
  onStatusFilterChange,
  onSelect,
  selectedIds,
  onToggleSelect,
}: {
  tasks: AnnotationTaskItem[];
  imageId: string;
  statusFilter: string;
  onStatusFilterChange: (s: string) => void;
  onSelect: (id: string) => void;
  selectedIds: Set<string>;
  onToggleSelect: (id: string) => void;
}) {
  const filtered = tasks.filter((t) => !statusFilter || t.status === statusFilter);
  return (
    <div className="rounded-[var(--radius-md)] border border-[var(--color-border)] p-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-medium">图片队列</h3>
        <select
          className="rounded border px-2 py-1 text-xs"
          value={statusFilter}
          onChange={(e) => onStatusFilterChange(e.target.value)}
        >
          <option value="">全部</option>
          <option value="pending">待标注</option>
          <option value="in_progress">进行中</option>
          <option value="completed">已完成</option>
        </select>
      </div>
      <div className="mt-2 max-h-[55vh] space-y-1 overflow-auto">
        {filtered.map((t) => (
          <div
            key={t.id}
            className={`flex items-start gap-2 rounded-[var(--radius-sm)] px-2 py-2 ${
              t.image_id === imageId ? "bg-[var(--color-brand-muted)]" : "hover:bg-[var(--color-bg-muted)]"
            }`}
          >
            <input
              type="checkbox"
              checked={selectedIds.has(t.image_id)}
              onChange={() => onToggleSelect(t.image_id)}
              onClick={(e) => e.stopPropagation()}
            />
            <button type="button" className="flex-1 text-left text-sm" onClick={() => onSelect(t.image_id)}>
              <span className="block truncate">{t.filename || t.image_id}</span>
              <span className="text-xs text-[var(--color-text-muted)]">{t.status}</span>
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
