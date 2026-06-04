import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { InfoIcon } from "@/components/ui/info-icon";

export function SectionHeader({
  title,
  info,
  description,
  className,
  titleClassName,
}: {
  title: ReactNode;
  info?: ReactNode;
  description?: ReactNode;
  className?: string;
  titleClassName?: string;
}) {
  return (
    <div className={cn(className)}>
      <h2
        className={cn(
          "flex items-center gap-2 text-base font-semibold text-foreground",
          titleClassName,
        )}
      >
        {title}
        {info ? <InfoIcon content={info} /> : null}
      </h2>
      {description ? (
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      ) : null}
    </div>
  );
}
