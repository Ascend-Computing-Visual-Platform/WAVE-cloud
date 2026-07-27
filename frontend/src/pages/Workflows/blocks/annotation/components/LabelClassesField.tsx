import { Input } from "@/components/ui/input";
import type { StepFieldComponentProps } from "../../../registry/types";
import { formatLabelClasses, parseLabelClasses } from "../labelClasses";

export function LabelClassesField({ field, value, onChange }: StepFieldComponentProps) {
  const classes = parseLabelClasses(value);

  const commit = (nextValue: string) => {
    onChange(formatLabelClasses(nextValue));
  };

  return (
    <div className="space-y-1.5">
      <Input
        className="nodrag nopan nowheel h-8 text-xs"
        value={value}
        placeholder={"placeholder" in field ? field.placeholder : undefined}
        aria-label={field.label}
        onChange={(event) => onChange(event.target.value)}
        onBlur={(event) => commit(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            commit(event.currentTarget.value);
          }
        }}
      />
      {classes.length > 0 ? (
        <div className="flex flex-wrap gap-1" aria-label={`${field.label} values`}>
          {classes.map((label) => (
            <span
              key={label.toLocaleLowerCase()}
              className="rounded border border-border bg-muted px-1.5 py-0.5 text-[10px] text-foreground"
            >
              {label}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}
