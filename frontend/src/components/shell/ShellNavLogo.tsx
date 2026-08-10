import { Link } from "react-router-dom";
import { PRODUCT_NAME } from "@/brand";
import { WaveLogoMark } from "@/components/WaveLogoMark";
import { cn } from "@/lib/utils";
import { ShellNavTooltip } from "./ShellNavRailUi";

export function ShellNavLogo({ inDrawer = false }: { inDrawer?: boolean }) {
  const link = (
    <Link
      to="/home"
      aria-label="返回应用首页"
      className={cn(
        "shell-nav-logo-link flex min-w-0 items-center justify-center transition-colors hover:bg-[var(--state-hover)]",
        inDrawer ? "w-fit gap-1.5 rounded-full px-2 py-1" : "shell-nav-link flex-1 gap-2 rounded-full px-2 py-1.5",
      )}
    >
      <WaveLogoMark className="shell-nav-logo-mark flex-none" />
      <span className="shell-nav-link-text truncate text-sm font-medium tracking-wide text-foreground">
        {PRODUCT_NAME}
      </span>
    </Link>
  );

  return <ShellNavTooltip label="返回应用首页">{link}</ShellNavTooltip>;
}
