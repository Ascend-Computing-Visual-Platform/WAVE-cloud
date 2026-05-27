import { Link } from "react-router-dom";

export function NavLogo() {
  return (
    <div className="flex w-full flex-none flex-col items-center border-b border-sidebar-border px-3 pb-3 pt-2">
      <Link
        to="/home"
        aria-label="返回应用首页"
        className="flex w-full flex-row items-center justify-center gap-2 rounded-full px-2 py-1.5 transition-colors hover:bg-[var(--state-hover)]"
      >
        <svg className="h-6 w-6 flex-none text-foreground">
          <use href="#logomark" />
        </svg>
        <span className="truncate text-sm font-medium tracking-wide text-foreground">
          WAVE
        </span>
      </Link>
    </div>
  );
}
