"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

export function InfoIcon({
  content,
  iconClassName = "far fa-info-circle text-xs",
  className,
  side = "top",
  sideOffset = 6,
}: {
  content: ReactNode;
  iconClassName?: string;
  className?: string;
  side?: "top" | "right" | "bottom" | "left";
  sideOffset?: number;
}) {
  if (!content) return null;

  return (
    <TooltipProvider delayDuration={200}>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            className={cn(
              "inline-flex size-5 shrink-0 cursor-help items-center justify-center rounded-full border-0 bg-transparent p-0 text-muted-foreground hover:text-foreground",
              className,
            )}
            aria-label={typeof content === "string" ? content : "More information"}
          >
            <i className={iconClassName} aria-hidden />
          </button>
        </TooltipTrigger>
        <TooltipContent side={side} sideOffset={sideOffset} className="max-w-xs text-left">
          {content}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
