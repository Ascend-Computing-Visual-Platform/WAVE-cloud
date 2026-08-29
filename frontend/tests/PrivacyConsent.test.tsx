import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { PrivacyConsentGate } from "@/components/privacy/PrivacyConsentGate";
import { PRIVACY_CONSENT_STORAGE_KEY, hasCurrentPrivacyConsent, withdrawPrivacyConsent } from "@/privacy/privacyConsent";

describe("privacy consent", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => cleanup());

  it("blocks application content until the current policy is accepted", () => {
    render(<PrivacyConsentGate><div>受保护内容</div></PrivacyConsentGate>);
    expect(screen.queryByText("受保护内容")).not.toBeInTheDocument();
    const filingLink = screen.getByRole("link", { name: "湘ICP备2026034689号" });
    expect(filingLink).toHaveAttribute("href", "https://beian.miit.gov.cn");
    expect(filingLink).toHaveAttribute("target", "_blank");
    expect(filingLink).toHaveAttribute("rel", "noopener noreferrer");
    fireEvent.click(screen.getByRole("button", { name: "查看隐私政策" }));
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent("WAVE 隐私政策");
    const dialogFilingLink = within(dialog).getByRole("link", { name: "湘ICP备2026034689号" });
    expect(dialogFilingLink).toHaveAttribute("href", "https://beian.miit.gov.cn");
    expect(dialogFilingLink).toHaveAttribute("target", "_blank");
    expect(dialogFilingLink).toHaveAttribute("rel", "noopener noreferrer");
    fireEvent.click(screen.getByRole("button", { name: "我已阅读" }));
    fireEvent.click(screen.getByRole("button", { name: "同意并继续" }));
    expect(screen.getByText("受保护内容")).toBeInTheDocument();
    expect(hasCurrentPrivacyConsent()).toBe(true);
  });

  it("rejects stale policy records and supports withdrawal", () => {
    localStorage.setItem(PRIVACY_CONSENT_STORAGE_KEY, JSON.stringify({ policyVersion: "old", consentedAt: new Date().toISOString() }));
    expect(hasCurrentPrivacyConsent()).toBe(false);
    localStorage.setItem(PRIVACY_CONSENT_STORAGE_KEY, JSON.stringify({ policyVersion: "2026-08-03-v3", consentedAt: new Date().toISOString() }));
    withdrawPrivacyConsent();
    expect(hasCurrentPrivacyConsent()).toBe(false);
  });
});
