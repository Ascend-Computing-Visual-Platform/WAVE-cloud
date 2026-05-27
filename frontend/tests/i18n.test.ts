import { describe, expect, it } from "vitest";
import i18n from "@/i18n";

describe("i18n", () => {
  it("defaults to zh-CN", () => {
    expect(i18n.language).toBe("zh-CN");
  });

  it("resolves common and nav keys", () => {
    expect(i18n.t("common:close")).toBe("关闭");
    expect(i18n.t("nav:agent")).toBe("Agent");
    expect(i18n.t("nav:projects")).toBe("项目");
  });

  it("resolves workspace role labels", () => {
    expect(i18n.t("workspace:roleAdmin")).toBe("管理员");
    expect(i18n.t("workspace:roleMember")).toBe("成员");
  });
});
