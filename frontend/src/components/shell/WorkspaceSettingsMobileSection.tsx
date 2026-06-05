import { useTranslation } from "react-i18next";
import { ShellNavLinkItem } from "./ShellNavLinkItem";
import { ShellNavSectionLabel } from "./ShellNavSectionLabel";
import { WORKSPACE_SETTINGS_NAV } from "./shellNavConfig";

export function WorkspaceSettingsMobileSection() {
  const { t } = useTranslation("nav");

  return (
    <div className="mt-2 flex w-full flex-col gap-0.5 border-t border-sidebar-border pt-2">
      <ShellNavSectionLabel>{t("workspaceSettingsMenuTitle")}</ShellNavSectionLabel>
      {WORKSPACE_SETTINGS_NAV.items.map((item) => (
        <ShellNavLinkItem
          key={item.to}
          to={item.to}
          label={t(item.labelKey)}
          icon={item.icon}
        />
      ))}
    </div>
  );
}
