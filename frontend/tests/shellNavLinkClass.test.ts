import { describe, expect, it } from "vitest";
import {
  shellListItemClass,
  shellMenuIcon,
  shellNavLinkClass,
  workspaceSwitcherItemClass,
} from "@/components/shell/shellNavLinkClass";

describe("shellNavLinkClass", () => {
  it("shellMenuIcon normalizes icon classes", () => {
    expect(shellMenuIcon("fa-bolt")).toContain("fa-solid");
    expect(shellMenuIcon("fa-solid fa-bolt")).toBe("fa-solid fa-bolt");
    expect(shellMenuIcon("bolt")).toContain("fa-bolt");
  });

  it("shellListItemClass reflects active disabled danger", () => {
    expect(shellListItemClass({ active: true })).toContain("menu-list-item-active-bg");
    expect(shellListItemClass({ disabled: true })).toContain("pointer-events-none");
    expect(shellListItemClass({ danger: true })).toContain("destructive");
  });

  it("shellNavLinkClass and workspaceSwitcherItemClass", () => {
    expect(shellNavLinkClass(true)).toContain("sidebar-accent");
    expect(shellNavLinkClass(false, "extra")).toContain("extra");
    expect(workspaceSwitcherItemClass(true)).toContain("menu-list-item-active-bg");
    expect(workspaceSwitcherItemClass(false)).toContain("menu-list-item-fg");
  });
});
