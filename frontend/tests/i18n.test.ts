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

  it("resolves version step preview keys", () => {
    expect(i18n.t("projects:versionsPage.stepPreview.original")).toBe("原始");
    expect(i18n.t("projects:versionsPage.stepPreview.processed")).toBe("处理后");
  });

  it("loads visionEvents namespace", () => {
    expect(i18n.t("visionEvents:title")).toBe("视觉事件");
  });

  it("loads trainStudio namespace", () => {
    expect(i18n.t("trainStudio:title")).toBe("低代码训练配置");
    expect(i18n.t("trainStudio:projectTitle", { name: "Demo" })).toBe("训练 Demo");
    expect(i18n.t("trainStudio:yoloCheck.pending")).toBe("YOLO 校验结果");
    expect(i18n.t("trainStudio:yoloCheck.valid")).toBe("YOLO 结构可用");
    expect(i18n.t("trainStudio:yoloCheck.invalid")).toBe("YOLO 结构需修复");
  });
});
