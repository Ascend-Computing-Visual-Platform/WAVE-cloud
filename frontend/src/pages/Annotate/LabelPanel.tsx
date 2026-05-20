export type LabelDef = { name: string; color: string; visible: boolean };

const DEFAULT_LABELS: LabelDef[] = [
  { name: "object", color: "#6066f0", visible: true },
  { name: "person", color: "#10b981", visible: true },
];

export function LabelPanel({
  labels,
  active,
  onActiveChange,
  onToggleVisible,
}: {
  labels: LabelDef[];
  active: string;
  onActiveChange: (name: string) => void;
  onToggleVisible: (name: string) => void;
}) {
  const list = labels.length ? labels : DEFAULT_LABELS;
  return (
    <div className="rounded-[var(--radius-md)] border border-[var(--color-border)] p-4">
      <h3 className="text-sm font-medium">标签</h3>
      <ul className="mt-3 space-y-2">
        {list.map((l) => (
          <li key={l.name} className="flex items-center justify-between gap-2 text-sm">
            <button
              type="button"
              className={`flex items-center gap-2 ${active === l.name ? "font-semibold text-[var(--color-brand)]" : ""}`}
              onClick={() => onActiveChange(l.name)}
            >
              <span
                className="inline-block h-3 w-3 rounded-full"
                style={{ backgroundColor: l.color }}
              />
              {l.name}
            </button>
            <button
              type="button"
              className="text-xs text-[var(--color-text-muted)]"
              onClick={() => onToggleVisible(l.name)}
            >
              {l.visible ? "隐藏" : "显示"}
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-[var(--color-text-muted)]">快捷键: 1-4 切换工具</p>
    </div>
  );
}
