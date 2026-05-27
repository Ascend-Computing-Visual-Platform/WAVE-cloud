import { cn } from "@/lib/utils";

export const rowMenuPanelClass = cn(
  "!min-w-[11rem] !max-w-[calc(100vw-2rem)]",
  "[&_[role=menuitem]]:max-w-none",
  "[&_span]:max-w-none [&_span]:overflow-visible [&_span]:whitespace-nowrap",
);
