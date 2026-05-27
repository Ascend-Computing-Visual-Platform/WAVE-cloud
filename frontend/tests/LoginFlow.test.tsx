import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "@/App";

vi.mock("@/api/datasets", () => ({
  listDatasets: vi.fn(() => Promise.resolve([])),
  createDataset: vi.fn(),
  uploadDatasetImage: vi.fn(),
}));

vi.mock("@/api/activity", () => ({
  listActivity: vi.fn(() => Promise.resolve([])),
}));

vi.mock("@/api/copilot", () => ({
  createCopilotSession: vi.fn(),
  listCopilotSessions: vi.fn(() => Promise.resolve([])),
  sendCopilotMessage: vi.fn(),
  streamCopilotMessage: vi.fn(),
}));

vi.mock("@/api/copilotHealth", () => ({
  isCopilotAvailable: vi.fn(() => Promise.resolve(true)),
}));

vi.mock("@/api/workspaces", () => ({
  createWorkspace: vi.fn(),
  getWorkspaceUsage: vi.fn(() => Promise.resolve({
    workspace_id: "demo",
    used: 0,
    limit: 15,
    reset_at: "2026-05-27T00:00:00Z",
    reset_label: "monthly",
  })),
  listWorkspaces: vi.fn(() =>
    Promise.resolve([
      { id: "demo", name: "Demo Workspace", slug: "demo", plan: "Free", member_count: 1 },
    ]),
  ),
}));

vi.mock("@/api/auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/api/auth")>();
  return {
    ...actual,
    login: vi.fn((username: string, password: string) => {
      if (username === "homeuser" && password === "password1") {
        return Promise.resolve({
          access_token: "jwt-for-homeuser",
          user: {
            id: 1,
            username,
            display_name: "Home User",
            created_at: "2026-05-27T00:00:00Z",
          },
        });
      }
      return Promise.reject(new Error("用户名或密码错误"));
    }),
    register: vi.fn(),
    githubAuthorize: vi.fn(),
    wechatAuthorize: vi.fn(),
    huaweiConsumerAuthorize: vi.fn(),
    huaweiDemoLogin: vi.fn(),
    githubExchangeCode: vi.fn(),
    wechatExchangeCode: vi.fn(),
    huaweiConsumerExchangeCode: vi.fn(),
    huaweiExchangeCode: vi.fn(),
  };
});

vi.mock("@/socket/socketClient", () => ({
  connectSocket: vi.fn(),
  disconnectSocket: vi.fn(),
}));

describe("home login flow", () => {
  beforeEach(() => {
    localStorage.clear();
    window.history.pushState({}, "", "/");
  });

  it("redirects anonymous home visits to login and returns home after login", async () => {
    render(<App />);

    expect(await screen.findByText("快捷登录")).toBeInTheDocument();
    expect(window.location.pathname).toBe("/login");

    fireEvent.change(screen.getByLabelText("用户名"), {
      target: { value: "homeuser" },
    });
    fireEvent.change(screen.getByLabelText("安全密码"), {
      target: { value: "password1" },
    });
    fireEvent.click(screen.getByRole("button", { name: "登录系统" }));

    await waitFor(() => {
      expect(localStorage.getItem("access_token")).toBe("jwt-for-homeuser");
      expect(window.location.pathname).toBe("/home");
    });
    expect(await screen.findByRole("heading", { name: /homeuser/ })).toBeInTheDocument();
  });
});
