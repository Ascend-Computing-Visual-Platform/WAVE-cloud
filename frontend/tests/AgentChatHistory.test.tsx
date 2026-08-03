import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ listCopilotSessions: vi.fn(), listAgentSessions: vi.fn() }));

vi.mock("@/api/copilot", () => ({ listCopilotSessions: api.listCopilotSessions }));
vi.mock("@/api/agent", () => ({ listAgentSessions: api.listAgentSessions }));

import { AgentChatHistory } from "@/components/agent/AgentChatHistory";

describe("AgentChatHistory", () => {
  it("loads Copilot session history and displays the Copilot goal", async () => {
    api.listCopilotSessions.mockResolvedValue([
      { id: "copilot-1", status: "active", goal_text: "标注安全帽", updated_at: new Date().toISOString() },
    ]);
    render(<AgentChatHistory open currentId={null} onClose={vi.fn()} onSelect={vi.fn()} />);

    await waitFor(() => expect(screen.getByText("标注安全帽")).toBeInTheDocument());
    expect(api.listCopilotSessions).toHaveBeenCalledOnce();
    expect(api.listAgentSessions).not.toHaveBeenCalled();
  });
});
