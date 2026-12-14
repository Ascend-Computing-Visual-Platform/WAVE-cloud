import { NavLink } from "react-router-dom";

export function AboutNavigation() {
  return (
    <nav aria-label="WAVE 介绍" className="flex flex-wrap gap-2">
      {[
        { to: "/about", label: "团队介绍" },
        { to: "/demo", label: "答辩演示" },
      ].map(({ to, label }) => (
        <NavLink
          key={to}
          to={to}
          className={({ isActive }) =>
            `inline-flex min-h-11 items-center rounded-full px-5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
              isActive
                ? "bg-primary text-primary-foreground"
                : "bg-muted text-muted-foreground hover:text-foreground"
            }`
          }
        >
          {label}
        </NavLink>
      ))}
    </nav>
  );
}
