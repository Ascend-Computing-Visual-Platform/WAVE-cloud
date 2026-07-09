import { Fragment } from "react";
import { useTranslation } from "react-i18next";
import { ShellNavLinkItem } from "./ShellNavLinkItem";
import { ShellNavMenuItem } from "./ShellNavMenuItem";
import { ShellNavSectionLabel } from "./ShellNavSectionLabel";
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
          {section.titleKey ? <ShellNavSectionLabel>{t(section.titleKey)}</ShellNavSectionLabel> : null}
          {section.items.map((item) =>
            isNavMenu(item) ? (
              <ShellNavMenuItem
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
              <ShellNavLinkItem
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
        <ShellNavLinkItem
          key={item.to}
          to={item.to}
          label={t(item.labelKey)}
          icon={item.icon}
          end={item.end}
        />
      ))}
      {includeWorkspaceSettings ? (
        <ShellNavMenuItem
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
