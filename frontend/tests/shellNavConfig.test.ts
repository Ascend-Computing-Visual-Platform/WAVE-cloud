import { describe, expect, it } from "vitest";
import {
  isNavMenu,
  SHELL_NAV_BOTTOM_ITEMS,
  SHELL_NAV_SECTIONS,
  WORKSPACE_SETTINGS_NAV,
  type NavLinkConfig,
} from "@/components/shell/shellNavConfig";
import i18n from "@/i18n";

describe("shellNavConfig", () => {
  it("isNavMenu distinguishes menu vs link", () => {
    const link: NavLinkConfig = { to: "/home", labelKey: "agent", icon: "fa-home" };
    expect(isNavMenu(link)).toBe(false);
    expect(isNavMenu(WORKSPACE_SETTINGS_NAV)).toBe(true);
  });

  it("includes deploy route and excludes vision-events without a standalone train studio", () => {
    const topItems = SHELL_NAV_SECTIONS.flatMap((s) => s.items);
    const deployLink = topItems.find((i) => !isNavMenu(i) && "to" in i && i.to === "/deploy");
    expect(deployLink).toBeDefined();
    if (deployLink && !isNavMenu(deployLink)) {
      expect(deployLink.matchPaths).toContain("/deploy");
    }
    const vision = SHELL_NAV_SECTIONS[1]?.items.find(
      (i) => !isNavMenu(i) && i.to === "/vision-events",
    );
    const trainStudio = SHELL_NAV_SECTIONS[1]!.items.find(
      (i) => !isNavMenu(i) && i.to === "/train-studio",
    );
    expect(vision).toBeUndefined();
    expect(trainStudio).toBeUndefined();
    expect(SHELL_NAV_BOTTOM_ITEMS).toEqual([]);
    expect(i18n.t("nav:deploy")).toBe("部署");
  });
});
