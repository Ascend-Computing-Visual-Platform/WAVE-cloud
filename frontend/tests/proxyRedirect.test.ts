import { describe, expect, it } from "vitest";
import { isBackendOnlyRedirectHost } from "@/lib/proxyRedirect";

describe("isBackendOnlyRedirectHost", () => {
  it.each(["api", "web", "0.0.0.0", "127.0.0.1", "localhost", "LOCALHOST"])(
    "recognizes backend-only host %s",
    (host) => {
      expect(isBackendOnlyRedirectHost(host)).toBe(true);
    },
  );

  it("does not rewrite external hosts", () => {
    expect(isBackendOnlyRedirectHost("example.com")).toBe(false);
  });
});
