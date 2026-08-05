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
  CopilotSseEvent,
  CopilotSessionDetail,
  CopilotSessionSummary,
  CopilotTurnContext,
} from "@/types/api";
import { parseCopilotSseBlock } from "@/lib/copilotEventState";

export type CopilotApprovalInput =
  | { approved: boolean; editedArguments?: Record<string, unknown>; comment?: string }
  | { response: string };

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
  context?: CopilotTurnContext,
): Promise<{ status: string; events?: unknown[]; job_id?: string | null }> {
  if (isMockEnabled()) {
    const res = await mockCopilotMessage(sessionId, content);
    if (!res.ok) throw new Error(res.error);
    return res.data;
  }
  return unwrapApi(
    api.post<ApiEnvelope<{ status: string; events?: unknown[]; job_id?: string | null }>>(
      `/copilot/sessions/${sessionId}/messages`,
      { content, ...(context ? { context } : {}) },
    ),
  );
}

export async function approveCopilotAction(
  sessionId: string,
  actionId: string,
  input: CopilotApprovalInput,
): Promise<{ session: CopilotSessionDetail }> {
  if (isMockEnabled()) {
    const res = await mockCopilotApprove(sessionId, actionId, "approved" in input ? input.approved : true);
    if (!res.ok) throw new Error(res.error);
    return res.data;
  }
  return unwrapApi(
    api.post<ApiEnvelope<{ session: CopilotSessionDetail }>>(
      `/copilot/sessions/${sessionId}/approve`,
      {
        action_id: actionId,
        ...("response" in input
          ? { response: input.response }
          : {
              approved: input.approved,
              ...(input.editedArguments ? { edited_arguments: input.editedArguments } : {}),
              ...(input.comment ? { comment: input.comment } : {}),
            }),
      },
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
  context: CopilotTurnContext | undefined,
  onEvent: (event: CopilotSseEvent) => void,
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
        body: JSON.stringify({ content, ...(context ? { context } : {}) }),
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
      let doneSeen = false;
      const finish = () => {
        if (doneSeen) return;
        doneSeen = true;
        onDone();
      };
      const processBlock = (block: string) => {
        const event = parseCopilotSseBlock(block);
        if (!event) return;
        onEvent(event);
        if (event.type === "done") finish();
      };
      const processBufferedBlocks = (atEof = false) => {
        const parts = buffer.split(/\r?\n\r?\n/);
        buffer = parts.pop() ?? "";
        parts.forEach(processBlock);
        if (atEof && buffer.trim()) {
          processBlock(buffer);
          buffer = "";
        }
      };
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        processBufferedBlocks();
      }
      buffer += decoder.decode();
      processBufferedBlocks(true);
      finish();
    } catch (e) {
      if ((e as Error).name !== "AbortError") {
        onError(e instanceof Error ? e : new Error(String(e)));
      }
    }
  })();

  return () => controller.abort();
}
