import type { ProjectTypeOption } from "./ProjectTypeCard";
import { ProjectTypeCard } from "./ProjectTypeCard";

const DEFAULT_TYPES: ProjectTypeOption[] = [
  {
    id: "object-detection",
    label: "Object Detection",
    projectType: "object-detection",
    gradient:
      "linear-gradient(135deg, #c4b5fd 0%, #818cf8 50%, #38bdf8 100%)",
  },
  {
    id: "instance-segmentation",
    label: "Instance Segmentation",
    projectType: "segmentation",
    gradient:
      "linear-gradient(135deg, #f9a8d4 0%, #c084fc 50%, #a78bfa 100%)",
  },
  {
    id: "keypoint-detection",
    label: "Keypoint Detection",
    projectType: "classification",
    gradient:
      "linear-gradient(135deg, #fde68a 0%, #fbbf24 50%, #f97316 100%)",
  },
];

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
    <div className="grid h-full min-h-0 w-full auto-rows-fr grid-cols-1 gap-4 overflow-hidden bg-muted/50 p-4 sm:grid-cols-2 lg:grid-cols-1 2xl:grid-cols-2">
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
