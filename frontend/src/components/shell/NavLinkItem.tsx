import { NavLink } from "react-router-dom";

export function NavLinkItem({
  to,
  label,
  icon,
  end,
  external,
}: {
  to: string;
  label: string;
  icon: string;
  end?: boolean;
  external?: boolean;
}) {
  const cls = ({ isActive }: { isActive: boolean }) =>
    `group relative flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm transition-colors ${
      isActive
        ? "bg-nav-item-hover font-medium text-white"
        : "text-gray-300 hover:bg-nav-item-hover hover:text-white"
    }`;

  const content = (
    <>
      <span className="relative flex w-4 justify-center">
        <i className={`far fa-fw ${icon} text-xs opacity-90`} />
        <i
          className={`fas fa-fw ${icon} absolute left-0 top-0 text-xs opacity-0 transition-opacity group-hover:opacity-100`}
        />
      </span>
      <span className="truncate">{label}</span>
    </>
  );

  if (external) {
    return (
      <a
        href={to}
        target="_blank"
        rel="noopener noreferrer"
        className="group relative flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-gray-300 transition-colors hover:bg-nav-item-hover hover:text-white"
      >
        {content}
      </a>
    );
  }

  return (
    <NavLink to={to} end={end} className={cls}>
      {content}
    </NavLink>
  );
}
