import { Link } from "react-router-dom";

export function NavLogo() {
  return (
    <div className="logo-container group relative flex w-full flex-none flex-col items-center justify-center gap-1 border-b border-gray-700 pb-3 pt-0.5">
      <Link
        to="/home"
        aria-label="返回应用首页"
        className="logos buttonItem group relative flex w-full flex-row items-center justify-center gap-2"
      >
        <svg className="logomark relative h-5 w-5 flex-none">
          <use href="#logomark" />
        </svg>
        <span className="wordmark truncate pb-0.5 text-sm font-semibold tracking-tight text-white">
          WAVE
        </span>
      </Link>
    </div>
  );
}
