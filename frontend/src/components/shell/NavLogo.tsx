import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";
import { useShellNavStore } from "@/stores/shellNavStore";
import { shellNavRailItemClass } from "./shellNavLinkClass";
import { ShellNavTooltip } from "./ShellNavRailUi";

export function NavLogo({ inDrawer = false }: { inDrawer?: boolean }) {
  const collapsed = useShellNavStore((s) => s.collapsed);

  const link = (
    <Link
      to="/home"
      aria-label="返回应用首页"
      className={cn(
        "shell-nav-logo-link flex min-w-0 items-center justify-center transition-colors hover:bg-[var(--state-hover)]",
        inDrawer
          ? "w-fit gap-1.5 rounded-full px-2 py-1"
          : collapsed
            ? shellNavRailItemClass(false)
            : "flex-1 gap-2 rounded-full px-2 py-1.5",
      )}
    >
      <svg className="shell-nav-logo-mark flex-none text-primary">
        <use href="#logomark" />
      </svg>
      <span className="shell-nav-link-text truncate text-sm font-medium tracking-wide text-foreground">
        WAVE
      </span>
    </Link>
  );

  return <ShellNavTooltip label="返回应用首页">{link}</ShellNavTooltip>;
}
