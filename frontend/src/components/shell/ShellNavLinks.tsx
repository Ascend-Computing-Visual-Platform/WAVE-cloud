import { Fragment } from "react";
import { useTranslation } from "react-i18next";
import { NavLinkItem } from "./NavLinkItem";
import { NavMenuItem } from "./NavMenuItem";
import { NavSectionLabel } from "./NavSectionLabel";
import {
  isNavMenu,
  SHELL_NAV_BOTTOM_ITEMS,
  SHELL_NAV_SECTIONS,
  WORKSPACE_SETTINGS_NAV,
} from "./shellNavConfig";

export function ShellNavLinks({ includeWorkspaceSettings = true }: { includeWorkspaceSettings?: boolean }) {
  const { t } = useTranslation("nav");

  return (
    <>
      {SHELL_NAV_SECTIONS.map((section, idx) => (
        <Fragment key={section.titleKey ?? `section-${idx}`}>
          {section.titleKey ? <NavSectionLabel>{t(section.titleKey)}</NavSectionLabel> : null}
          {section.items.map((item) =>
            isNavMenu(item) ? (
              <NavMenuItem
                key={item.labelKey}
                label={t(item.labelKey)}
                icon={item.icon}
                items={item.items.map((sub) => ({
                  ...sub,
                  label: t(sub.labelKey),
                }))}
                matchPaths={item.matchPaths}
              />
            ) : (
              <NavLinkItem
                key={`${item.to}-${item.labelKey}`}
                to={item.to}
                label={t(item.labelKey)}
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
          label={t(item.labelKey)}
          icon={item.icon}
          end={item.end}
        />
      ))}
      {includeWorkspaceSettings ? (
        <NavMenuItem
          label={t(WORKSPACE_SETTINGS_NAV.labelKey)}
          icon={WORKSPACE_SETTINGS_NAV.icon}
          menuTitle={t("workspaceSettingsMenuTitle")}
          panelVariant="account"
          matchPaths={WORKSPACE_SETTINGS_NAV.matchPaths}
          items={WORKSPACE_SETTINGS_NAV.items.map((sub) => ({
            ...sub,
            label: t(sub.labelKey),
          }))}
        />
      ) : null}
    </>
  );
}
