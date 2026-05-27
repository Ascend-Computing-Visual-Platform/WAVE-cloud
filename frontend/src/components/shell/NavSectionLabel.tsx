import type { ReactNode } from "react";
import { useShellNavStore } from "@/stores/shellNavStore";

export function NavSectionLabel({ children }: { children: ReactNode }) {
  const collapsed = useShellNavStore((s) => s.collapsed);
  if (collapsed) return null;

  return (
    <p
      className="pointer-events-none px-4 pt-3 pb-1 text-xs font-medium text-muted-foreground"
      role="none"
    >
      {children}
    </p>
  );
}
