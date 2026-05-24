import type { ReactNode } from "react";

export function NavSectionLabel({ children }: { children: ReactNode }) {
  return (
    <p
      className="pointer-events-none px-4 pt-3 pb-1 text-xs font-medium text-muted-foreground"
      role="none"
    >
      {children}
    </p>
  );
}
