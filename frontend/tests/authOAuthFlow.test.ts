import { beforeEach, describe, expect, it } from "vitest";
import { verifyAndConsumeOAuthFlow } from "@/api/auth";

const FLOW_KEY = "wave.oauth.flow";

describe("OAuth browser flow correlation", () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it("accepts the expected unexpired flow exactly once", () => {
    sessionStorage.setItem(FLOW_KEY, JSON.stringify({
      flow_nonce: "flow-1",
      provider: "github",
      expires_at: Date.now() + 60_000,
    }));
    expect(verifyAndConsumeOAuthFlow("flow-1", "github")).toBe(true);
    expect(verifyAndConsumeOAuthFlow("flow-1", "github")).toBe(false);
  });

  it("rejects provider mismatch and expired flows", () => {
    sessionStorage.setItem(FLOW_KEY, JSON.stringify({
      flow_nonce: "flow-2",
      provider: "wechat",
      expires_at: Date.now() + 60_000,
    }));
    expect(verifyAndConsumeOAuthFlow("flow-2", "github")).toBe(false);

    sessionStorage.setItem(FLOW_KEY, JSON.stringify({
      flow_nonce: "flow-3",
      provider: "github",
      expires_at: Date.now() - 1,
    }));
    expect(verifyAndConsumeOAuthFlow("flow-3", "github")).toBe(false);
  });
});
