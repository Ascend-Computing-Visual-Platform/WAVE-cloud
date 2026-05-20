export type AnnotateTool = "box" | "polygon" | "smart" | "eraser";

export function Toolbar({
  tool,
  onToolChange,
}: {
  tool: AnnotateTool;
  onToolChange: (t: AnnotateTool) => void;
}) {
  const items: { id: AnnotateTool; label: string }[] = [
    { id: "box", label: "框选" },
    { id: "polygon", label: "多边形" },
    { id: "smart", label: "智能点击" },
    { id: "eraser", label: "橡皮" },
  ];
  return (
    <div className="flex flex-wrap gap-1">
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          className={`rounded-[var(--radius-sm)] px-3 py-1.5 text-xs ${
            tool === item.id
              ? "bg-[var(--color-brand)] text-white"
              : "border border-[var(--color-border)] hover:border-[var(--color-brand)]"
          }`}
          onClick={() => onToolChange(item.id)}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}
