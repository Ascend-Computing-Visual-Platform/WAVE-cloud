import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { UpgradePromptDialog } from "@/components/shell/UpgradePromptDialog";
import { notifyTierRequired, registerTierUpgradeListener } from "@/lib/tierUpgradeStore";
import { renderWithRouter } from "./testUtils";

describe("UpgradePromptDialog", () => {
  afterEach(() => {
    cleanup();
    registerTierUpgradeListener(null);
  });
  it("opens with Business tier label and upgrade link", async () => {
    renderWithRouter(<UpgradePromptDialog />);
    notifyTierRequired({
      required: "business",
      current: "standard",
      upgrade_url: "/workspace-settings/plan?upgrade=business",
    });
    await waitFor(() => {
      expect(screen.getByText(/需要 Business 工作区/)).toBeInTheDocument();
    });
    const link = screen.getByRole("link", { name: /查看升级选项/ });
    expect(link).toHaveAttribute("href", "/workspace-settings/plan?upgrade=business");
  });

  it("uses default plan path when upgrade_url is not relative", async () => {
    renderWithRouter(<UpgradePromptDialog />);
    notifyTierRequired({
      required: "business",
      current: "standard",
      upgrade_url: "https://billing.example.com",
    });
    await waitFor(() => {
      expect(screen.getByRole("link", { name: /查看升级选项/ })).toHaveAttribute(
        "href",
        "/workspace-settings/plan",
      );
    });
  });

  it("closes when dismiss is clicked", async () => {
    renderWithRouter(<UpgradePromptDialog />);
    notifyTierRequired({
      required: "business",
      current: "standard",
      upgrade_url: "/workspace-settings/plan",
    });
    await waitFor(() => screen.getByText(/需要 Business 工作区/));
    fireEvent.click(screen.getByRole("button", { name: /稍后再说/ }));
    await waitFor(() => {
      expect(screen.queryByText(/需要 Business 工作区/)).not.toBeInTheDocument();
    });
  });
});
