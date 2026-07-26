import { api, isMockEnabled, resolveApiBase, unwrapApi } from "@/api/client";
import {
  mockCopilotApprove,
  mockCopilotMessage,
  mockCopilotSessions,
  mockCreateCopilotSession,
  mockGetCopilotSession,
} from "@/mocks/mockApi";
import type {
  ApiEnvelope,
  CopilotSessionDetail,
  CopilotSessionSummary,
} from "@/types/api";

export async function listCopilotSessions(): Promise<CopilotSessionSummary[]> {
  if (isMockEnabled()) {
    const res = await mockCopilotSessions();
    if (!res.ok) throw new Error(res.error);
    return res.data;
  }
  return unwrapApi(api.get<ApiEnvelope<CopilotSessionSummary[]>>("/copilot/sessions"));
}

export async function createCopilotSession(goal?: string): Promise<CopilotSessionDetail> {
  if (isMockEnabled()) {
    const res = await mockCreateCopilotSession(goal);
    if (!res.ok) throw new Error(res.error);
    return res.data;
  }
  return unwrapApi(
    api.post<ApiEnvelope<CopilotSessionDetail>>("/copilot/sessions", { goal: goal ?? "" }),
  );
}

export async function getCopilotSession(sessionId: string): Promise<CopilotSessionDetail> {
  if (isMockEnabled()) {
    const res = await mockGetCopilotSession(sessionId);
    if (!res.ok) throw new Error(res.error);
    return res.data;
  }
  return unwrapApi(
    api.get<ApiEnvelope<CopilotSessionDetail>>(`/copilot/sessions/${sessionId}`),
  );
}

export async function sendCopilotMessage(
  sessionId: string,
  content: string,
): Promise<{ status: string; events?: unknown[]; job_id?: string | null }> {
  if (isMockEnabled()) {
    const res = await mockCopilotMessage(sessionId, content);
    if (!res.ok) throw new Error(res.error);
    return res.data;
  }
  return unwrapApi(
    api.post<ApiEnvelope<{ status: string; events?: unknown[]; job_id?: string | null }>>(
      `/copilot/sessions/${sessionId}/messages`,
      { content },
    ),
  );
}

export async function approveCopilotAction(
  sessionId: string,
  actionId: string,
  approved: boolean,
  comment?: string,
): Promise<{ session: CopilotSessionDetail }> {
  if (isMockEnabled()) {
    const res = await mockCopilotApprove(sessionId, actionId, approved);
    if (!res.ok) throw new Error(res.error);
    return res.data;
  }
  return unwrapApi(
    api.post<ApiEnvelope<{ session: CopilotSessionDetail }>>(
      `/copilot/sessions/${sessionId}/approve`,
      { action_id: actionId, approved, comment },
    ),
  );
}

export async function renameCopilotSession(sessionId: string, goalText: string): Promise<CopilotSessionSummary> {
  if (isMockEnabled()) {
    return { id: sessionId, status: "active", goal_text: goalText, updated_at: new Date().toISOString() };
  }
  return unwrapApi(
    api.patch<ApiEnvelope<CopilotSessionSummary>>(`/copilot/sessions/${sessionId}`, { goal_text: goalText }),
  );
}

export async function deleteCopilotSession(sessionId: string): Promise<void> {
  if (isMockEnabled()) {
    return;
  }
  await unwrapApi(api.delete<ApiEnvelope<{ deleted: true }>>(`/copilot/sessions/${sessionId}`));
}

export function streamCopilotMessage(
  sessionId: string,
  content: string,
  onEvent: (type: string, data: Record<string, unknown>) => void,
  onDone: () => void,
  onError: (err: Error) => void,
): () => void {
  const base = resolveApiBase();
  const token = localStorage.getItem("access_token");
  const controller = new AbortController();

  void (async () => {
    try {
      const res = await fetch(`${base}/copilot/sessions/${sessionId}/messages/stream`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ content }),
        signal: controller.signal,
      });
      if (!res.ok) {
        const text = await res.text();
        throw new Error(text || `HTTP ${res.status}`);
      }
      const reader = res.body?.getReader();
      if (!reader) throw new Error("无响应流");

      const decoder = new TextDecoder();
      let buffer = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split("\n\n");
        buffer = parts.pop() ?? "";
        for (const block of parts) {
          const lines = block.split("\n");
          let eventType = "message";
          let dataLine = "";
          for (const line of lines) {
            if (line.startsWith("event:")) eventType = line.slice(6).trim();
            if (line.startsWith("data:")) dataLine = line.slice(5).trim();
          }
          if (dataLine) {
            try {
              onEvent(eventType, JSON.parse(dataLine) as Record<string, unknown>);
            } catch {
              onEvent(eventType, { raw: dataLine });
            }
          }
          if (eventType === "done") onDone();
        }
      }
      onDone();
    } catch (e) {
      if ((e as Error).name !== "AbortError") {
        onError(e instanceof Error ? e : new Error(String(e)));
      }
    }
  })();

  return () => controller.abort();
}

export async function getCopilotLlmStatus(): Promise<Record<string, unknown>> {
  return unwrapApi(api.get<ApiEnvelope<Record<string, unknown>>>("/copilot/llm/status"));
}

export async function testCopilotLlmConnection(provider?: string, model?: string): Promise<Record<string, unknown>> {
  return unwrapApi(
    api.post<ApiEnvelope<Record<string, unknown>>>("/copilot/llm/test", { provider, model }),
  );
}
