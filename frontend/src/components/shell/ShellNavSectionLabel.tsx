import type { ReactNode } from "react";

export function ShellNavSectionLabel({ children }: { children: ReactNode }) {
  return (
    <p
      className="shell-nav-section-label pointer-events-none px-4 pt-3 pb-1 text-xs font-medium text-muted-foreground"
      role="none"
    >
      {children}
    </p>
  );
}
