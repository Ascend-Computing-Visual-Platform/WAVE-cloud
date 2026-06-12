import type { ProjectTypeOption } from "./ProjectTypeCard";
import { ProjectTypeCard } from "./ProjectTypeCard";
import { PROJECT_TYPES } from "../shared/projectTypes";

const DEFAULT_TYPES: ProjectTypeOption[] = PROJECT_TYPES.filter((t) => !t.hidden).map((t) => ({
  id: t.id,
  label: t.label,
  projectType: t.id,
  gradient: t.gradient,
}));

function ConveyorColumn({
  types,
  animationClass,
  onSelect,
}: {
  types: ProjectTypeOption[];
  animationClass: string;
  onSelect: (option: ProjectTypeOption) => void;
}) {
  return (
    <div className={`absolute left-0 w-full ${animationClass}`}>
      {[...types, ...types].map((t, i) => (
        <ProjectTypeCard key={`${t.id}-${i}`} option={t} onClick={onSelect} />
      ))}
    </div>
  );
}

function ConveyorViewport({
  types,
  animationClass,
  onSelect,
}: {
  types: ProjectTypeOption[];
  animationClass: string;
  onSelect: (option: ProjectTypeOption) => void;
}) {
  return (
    <div className="relative h-full min-h-[360px] overflow-hidden">
      <ConveyorColumn types={types} animationClass={animationClass} onSelect={onSelect} />
      <div
        className="pointer-events-none absolute inset-x-0 top-0 z-10 h-10 bg-gradient-to-b from-muted/50 to-transparent"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-10 bg-gradient-to-t from-muted/50 to-transparent"
        aria-hidden
      />
    </div>
  );
}

export function ProjectConveyor({
  onSelectType,
}: {
  onSelectType: (option: ProjectTypeOption) => void;
}) {
  return (
    <div className="grid h-full min-h-0 w-full auto-rows-fr grid-cols-1 gap-3 overflow-hidden bg-[var(--surface-container-high)] p-3 sm:grid-cols-2 lg:grid-cols-1 2xl:grid-cols-2">
      <div className="relative block min-h-0 sm:hidden lg:block 2xl:hidden">
        <ConveyorViewport
          types={DEFAULT_TYPES}
          animationClass="animate-conveyor-up-45"
          onSelect={onSelectType}
        />
      </div>
      <div className="relative hidden min-h-0 sm:block lg:hidden 2xl:block">
        <ConveyorViewport
          types={DEFAULT_TYPES}
          animationClass="animate-conveyor-up-60"
          onSelect={onSelectType}
        />
      </div>
      <div className="relative hidden min-h-0 sm:block lg:hidden 2xl:block">
        <ConveyorViewport
          types={[...DEFAULT_TYPES].reverse()}
          animationClass="animate-conveyor-up-50"
          onSelect={onSelectType}
        />
      </div>
    </div>
  );
}
