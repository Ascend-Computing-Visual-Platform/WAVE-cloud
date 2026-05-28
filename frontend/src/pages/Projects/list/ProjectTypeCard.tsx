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
    <div className="mb-3 px-1">
      <button
        type="button"
        className="flex w-full transform cursor-pointer flex-col gap-2 rounded-[var(--radius-md)] border border-[var(--outline-variant)] bg-card p-3 transition-colors duration-200 hover:bg-[var(--state-hover)] active:bg-[var(--state-pressed)]"
        aria-label={`创建 ${option.label} 项目`}
        onClick={() => onClick(option)}
      >
        <span className="text-center text-xs font-medium tracking-wide text-primary uppercase">
          {option.label}
        </span>
        <div
          className="aspect-video w-full overflow-hidden rounded-[var(--radius-sm)]"
          style={{ background: option.gradient }}
        />
      </button>
    </div>
  );
}
