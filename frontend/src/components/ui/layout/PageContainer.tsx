import type { ReactNode } from "react";
import { ScrollAreaFill } from "@/components/ui/scroll-area";

export function PageContainer({
  children,
  className = "",
  scrollClassName,
}: {
  children: ReactNode;
  className?: string;
  scrollClassName?: string;
}) {
  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      <ScrollAreaFill className={`min-h-0 flex-1 ${scrollClassName ?? ""}`}>
        <div
          className={`mx-auto flex w-full max-w-7xl flex-col gap-8 px-4 py-6 md:px-8 ${className}`}
        >
          {children}
        </div>
      </ScrollAreaFill>
    </div>
  );
}
