import React from "react";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it } from "vitest";
import { PrivateRoute } from "@/components/PrivateRoute";

describe("PrivateRoute", () => {
  afterEach(() => {
    localStorage.clear();
  });

  it("redirects to login when no token", () => {
    render(
      <MemoryRouter initialEntries={["/workspaces"]}>
        <Routes>
          <Route
            path="/workspaces"
            element={
              <PrivateRoute>
                <div>protected</div>
              </PrivateRoute>
            }
          />
          <Route path="/login" element={<div>login page</div>} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByText("login page")).toBeInTheDocument();
  });

  it("renders children when token exists", () => {
    localStorage.setItem("access_token", "test-token");
    render(
      <MemoryRouter initialEntries={["/workspaces"]}>
        <Routes>
          <Route
            path="/workspaces"
            element={
              <PrivateRoute>
                <div>protected</div>
              </PrivateRoute>
            }
          />
          <Route path="/login" element={<div>login page</div>} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByText("protected")).toBeInTheDocument();
  });
});
