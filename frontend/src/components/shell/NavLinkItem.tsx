import { NavLink } from "react-router-dom";

export function NavLinkItem({
  to,
  label,
  icon,
  end,
  external,
  bottom,
}: {
  to: string;
  label: string;
  icon: string;
  end?: boolean;
  external?: boolean;
  bottom?: boolean;
}) {
  const base =
    `navLink buttonItem group relative z-40 ${bottom ? "bottom " : ""}desktop`;

  const inner = (
    <span className="linkLabel">
      <i className={`far relative translate-y-0 scale-100 transition-all duration-200 fa-fw linkIcon ${icon}`}>
        <i
          className={`linkIconHover fas ${icon} absolute left-0 top-0 opacity-0 transition duration-200 group-hover:opacity-100`}
        />
      </i>
      <span className="linkText">{label}</span>
    </span>
  );

  if (external) {
    return (
      <a
        href={to}
        target="_blank"
        rel="noopener noreferrer"
        className={`${base} universe`}
        aria-label={label}
      >
        {inner}
      </a>
    );
  }

  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) => `${base}${isActive ? " selected" : ""}`}
    >
      {inner}
    </NavLink>
  );
}
