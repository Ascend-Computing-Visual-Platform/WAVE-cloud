import { describe, expect, it } from "vitest";
import {
  isNavMenu,
  SHELL_NAV_BOTTOM_ITEMS,
  SHELL_NAV_SECTIONS,
  type NavLinkConfig,
} from "@/components/shell/shellNavConfig";

describe("shellNavConfig", () => {
  it("isNavMenu distinguishes menu vs link", () => {
    const link: NavLinkConfig = { to: "/home", label: "Home", icon: "fa-home" };
    const menu = SHELL_NAV_SECTIONS[0]!.items.find((i) => isNavMenu(i))!;
    expect(isNavMenu(link)).toBe(false);
    expect(isNavMenu(menu)).toBe(true);
  });

  it("includes deploy and vision-events routes", () => {
    const topItems = SHELL_NAV_SECTIONS.flatMap((s) => s.items);
    const deployMenu = topItems.find((i) => isNavMenu(i) && i.label === "部署");
    expect(deployMenu).toBeDefined();
    if (deployMenu && isNavMenu(deployMenu)) {
      expect(deployMenu.matchPaths).toContain("/deploy");
    }
    const vision = SHELL_NAV_SECTIONS[1]!.items.find(
      (i) => !isNavMenu(i) && i.to === "/vision-events",
    );
    expect(vision).toBeDefined();
    expect(SHELL_NAV_BOTTOM_ITEMS[0]?.to).toBe("/universe");
  });
});
