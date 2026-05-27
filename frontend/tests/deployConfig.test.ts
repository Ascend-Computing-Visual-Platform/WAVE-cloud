import { describe, expect, it } from "vitest";
import { parseDeployTab } from "@/pages/Deploy/deployConfig";

describe("deployConfig", () => {
  it("parseDeployTab returns overview by default", () => {
    expect(parseDeployTab(null)).toBe("overview");
    expect(parseDeployTab("unknown")).toBe("overview");
  });

  it("parseDeployTab accepts valid tab ids", () => {
    expect(parseDeployTab("dedicated")).toBe("dedicated");
    expect(parseDeployTab("batch")).toBe("batch");
    expect(parseDeployTab("edge")).toBe("edge");
  });
});
