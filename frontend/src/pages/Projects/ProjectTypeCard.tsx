export type ProjectTypeOption = {
  id: string;
  label: string;
  projectType: string;
  gradient: string;
};

export function ProjectTypeCard({
  option,
  onClick,
}: {
  option: ProjectTypeOption;
  onClick: (option: ProjectTypeOption) => void;
}) {
  return (
    <div className="mb-4">
      <button
        type="button"
        className="flex w-full transform cursor-pointer flex-col gap-2 rounded-xl border-2 border-border bg-background p-4 shadow-none transition-colors duration-200 hover:border-primary/40 hover:bg-[var(--state-hover)]"
        aria-label={`创建 ${option.label} 项目`}
        onClick={() => onClick(option)}
      >
        <span className="text-center font-mono text-xs font-semibold text-primary">
          {option.label}
        </span>
        <div
          className="aspect-video w-full overflow-hidden rounded-lg bg-muted"
          style={{ background: option.gradient }}
        />
      </button>
    </div>
  );
}
