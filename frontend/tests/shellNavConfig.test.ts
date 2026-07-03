import { describe, expect, it } from "vitest";
import {
  isNavMenu,
  SHELL_NAV_BOTTOM_ITEMS,
  SHELL_NAV_SECTIONS,
  type NavLinkConfig,
} from "@/components/shell/shellNavConfig";
import i18n from "@/i18n";

describe("shellNavConfig", () => {
  it("isNavMenu distinguishes menu vs link", () => {
    const link: NavLinkConfig = { to: "/home", labelKey: "agent", icon: "fa-home" };
    const menu = SHELL_NAV_SECTIONS[0]!.items.find((i) => isNavMenu(i))!;
    expect(isNavMenu(link)).toBe(false);
    expect(isNavMenu(menu)).toBe(true);
  });

  it("includes deploy and vision-events routes without a standalone train studio", () => {
    const topItems = SHELL_NAV_SECTIONS.flatMap((s) => s.items);
    const deployMenu = topItems.find((i) => isNavMenu(i) && i.labelKey === "deploy");
    expect(deployMenu).toBeDefined();
    if (deployMenu && isNavMenu(deployMenu)) {
      expect(deployMenu.matchPaths).toContain("/deploy");
    }
    const vision = SHELL_NAV_SECTIONS[1]!.items.find(
      (i) => !isNavMenu(i) && i.to === "/vision-events",
    );
    const trainStudio = SHELL_NAV_SECTIONS[1]!.items.find(
      (i) => !isNavMenu(i) && i.to === "/train-studio",
    );
    expect(vision).toBeDefined();
    expect(trainStudio).toBeUndefined();
    expect(SHELL_NAV_BOTTOM_ITEMS).toEqual([]);
    expect(i18n.t("nav:deploy")).toBe("部署");
  });
});
