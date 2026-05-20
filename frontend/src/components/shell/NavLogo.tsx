import { Link } from "react-router-dom";
import { PRODUCT_NAME } from "@/brand";

export function NavLogo() {
  return (
    <div className="flex flex-col items-center gap-1 border-b border-gray-700 pb-3 pt-0.5">
      <Link
        to="/home"
        aria-label="返回首页"
        className="group relative flex w-full flex-row items-center justify-center gap-2 px-2"
      >
        <svg className="h-5 w-5 shrink-0 text-white" viewBox="0 0 20 20" aria-hidden>
          <circle cx="10" cy="10" r="10" fill="currentColor" opacity="0.15" />
          <path
            fill="currentColor"
            fillRule="evenodd"
            d="M10 4.5a4 4 0 0 0-3.2 6.4L10 16l3.2-5.1A4 4 0 1 0 10 4.5Z"
            clipRule="evenodd"
          />
        </svg>
        <span className="text-sm font-semibold tracking-tight text-white">{PRODUCT_NAME}</span>
      </Link>
    </div>
  );
}
