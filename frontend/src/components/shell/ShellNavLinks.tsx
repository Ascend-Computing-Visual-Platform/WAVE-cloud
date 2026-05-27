import { LayoutGroup } from "framer-motion";
import { Fragment } from "react";
import { NavLinkItem } from "./NavLinkItem";
import { NavMenuItem } from "./NavMenuItem";
import { NavSectionLabel } from "./NavSectionLabel";
import { isNavMenu, SHELL_NAV_BOTTOM_ITEMS, SHELL_NAV_SECTIONS } from "./shellNavConfig";

export function ShellNavLinks() {
  return (
    <LayoutGroup id="shell-nav">
    <>
      {SHELL_NAV_SECTIONS.map((section) => (
        <Fragment key={section.title ?? "global"}>
          {section.title ? <NavSectionLabel>{section.title}</NavSectionLabel> : null}
          {section.items.map((item) =>
            isNavMenu(item) ? (
              <NavMenuItem
                key={item.label}
                label={item.label}
                icon={item.icon}
                items={item.items}
                matchPaths={item.matchPaths}
              />
            ) : (
              <NavLinkItem
                key={`${item.to}-${item.label}`}
                to={item.to}
                label={item.label}
                icon={item.icon}
                end={item.end}
                matchPaths={item.matchPaths}
              />
            ),
          )}
        </Fragment>
      ))}
      {SHELL_NAV_BOTTOM_ITEMS.map((item) => (
        <NavLinkItem
          key={item.to}
          to={item.to}
          label={item.label}
          icon={item.icon}
          end={item.end}
        />
      ))}
    </>
    </LayoutGroup>
  );
}
