import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "@/App";

vi.mock("@/api/datasets", () => ({
  listDatasets: vi.fn(async () => []),
  createDataset: vi.fn(),
  uploadDatasetImage: vi.fn(),
}));

vi.mock("@/api/auth", () => ({
  login: vi.fn(async (username: string, password: string) => {
    if (username === "homeuser" && password === "password1") {
      return {
        access_token: "jwt-for-homeuser",
        user: {
          id: 1,
          username,
          display_name: "Home User",
          created_at: "2026-05-27T00:00:00Z",
        },
      };
    }
    throw new Error("用户名或密码错误");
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
}));

vi.mock("@/socket/socketClient", () => ({
  connectSocket: vi.fn(),
  disconnectSocket: vi.fn(),
}));

describe("home login flow", () => {
  beforeEach(() => {
    localStorage.clear();
    window.history.pushState({}, "", "/");
  });

  it("redirects anonymous home visits to login and returns to datasets after login", async () => {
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
      expect(window.location.pathname).toBe("/datasets");
    });
    expect(await screen.findByRole("heading", { name: /数据集/ })).toBeInTheDocument();
  });
});
