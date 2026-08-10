import { useCallback, useEffect, useRef, useState } from "react";
import {
  createCopilotSession,
  getCopilotSession,
  sendCopilotMessage,
  streamCopilotMessage,
  type WaveAgentSessionCreate,
} from "@/api/copilot";
import type { CopilotSessionDetail } from "@/types/api";

const EMPTY_SESSION_OPTIONS: WaveAgentSessionCreate = {};

export type AgentStreamEvent = {
  id: string;
  type: string;
  data: Record<string, unknown>;
};

function streamString(value: unknown, fallback: string): string {
  return typeof value === "string" || typeof value === "number"
    ? String(value)
    : fallback;
}

function streamEventLabel(type: string, data: Record<string, unknown>): string {
  if (type === "skill_selected") {
    return `已选择 Skill：${streamString(data.skill, "unknown")}`;
  }
  if (type === "tool_started") {
    return `正在调用工具：${streamString(data.tool, "unknown")}`;
  }
  if (type === "tool_result") {
    return `工具完成：${streamString(data.tool, "unknown")}`;
  }
  if (type === "proposal") {
    return `已生成审批提案：${streamString(data.tool, "unknown")}`;
  }
  if (type === "error") {
    return streamString(data.message, "WAVE Agent 执行失败");
  }
  const message = streamString(data.message, "");
  const summary = streamString(data.summary, "");
  return message || summary || `${type}: ${JSON.stringify(data).slice(0, 120)}`;
}

export function useCopilotSend(
  initialSessionId?: string | null,
  sessionOptions: WaveAgentSessionCreate = EMPTY_SESSION_OPTIONS,
) {
  const [session, setSession] = useState<CopilotSessionDetail | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [streamLog, setStreamLog] = useState<string[]>([]);
  const [streamEvents, setStreamEvents] = useState<AgentStreamEvent[]>([]);
  const [streamText, setStreamText] = useState("");
  const streamTextBufferRef = useRef("");
  const streamTextFrameRef = useRef<number | null>(null);
  const [loadingSession, setLoadingSession] = useState(!!initialSessionId);
  const abortRef = useRef<(() => void) | null>(null);
  const requestIdRef = useRef(0);

  const cancel = useCallback(() => {
    requestIdRef.current += 1;
    abortRef.current?.();
    abortRef.current = null;
    if (streamTextFrameRef.current !== null) {
      window.cancelAnimationFrame(streamTextFrameRef.current);
      streamTextFrameRef.current = null;
    }
    setBusy(false);
  }, []);

  const resetStream = useCallback(() => {
    if (streamTextFrameRef.current !== null) {
      window.cancelAnimationFrame(streamTextFrameRef.current);
      streamTextFrameRef.current = null;
    }
    streamTextBufferRef.current = "";
    setStreamLog([]);
    setStreamEvents([]);
    setStreamText("");
  }, []);

  const appendStreamText = useCallback((token: string) => {
    streamTextBufferRef.current += token;
    if (streamTextFrameRef.current !== null) return;
    streamTextFrameRef.current = window.requestAnimationFrame(() => {
      streamTextFrameRef.current = null;
      setStreamText(streamTextBufferRef.current);
    });
  }, []);

  const appendStreamEvent = useCallback(
    (type: string, data: Record<string, unknown>) => {
      setStreamEvents((previous) => [
        ...previous,
        {
          id: `${type}-${Date.now()}-${previous.length}`,
          type,
          data,
        },
      ]);
      setStreamLog((previous) => [...previous, streamEventLabel(type, data)]);
    },
    [],
  );

  useEffect(() => cancel, [cancel]);

  const refresh = useCallback(async (id: string) => {
    const s = await getCopilotSession(id);
    setSession(s);
    return s;
  }, []);

  useEffect(() => {
    if (!initialSessionId) {
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const s = await getCopilotSession(initialSessionId);
        if (!cancelled) setSession(s);
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "加载会话失败");
        }
      } finally {
        if (!cancelled) setLoadingSession(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [initialSessionId]);

  const ensureSession = useCallback(
    async (goal?: string) => {
      if (session) return session;
      const s = await createCopilotSession(goal, sessionOptions);
      setSession(s);
      return s;
    },
    [session, sessionOptions],
  );

  const appendUserMessage = useCallback((text: string) => {
    setSession((prev) =>
      prev
        ? {
            ...prev,
            messages: [
              ...prev.messages,
              {
                id: `local-${Date.now()}`,
                role: "user",
                content: { text },
              },
            ],
          }
        : prev,
    );
  }, []);

  const send = useCallback(
    async (text: string, options?: { stream?: boolean; goal?: string }) => {
      const trimmed = text.trim();
      if (!trimmed) return null;
      setError(undefined);
      setBusy(true);
      resetStream();
      const requestId = ++requestIdRef.current;
      const isCurrent = () => requestIdRef.current === requestId;
      try {
        const s = await ensureSession(options?.goal);
        if (!isCurrent()) return null;
        appendUserMessage(trimmed);
        const useStream = options?.stream !== false;
        if (useStream) {
          await new Promise<void>((resolve, reject) => {
            abortRef.current = streamCopilotMessage(
              s.id,
              trimmed,
              (type, data) => {
                if (!isCurrent()) return;
                if (type === "token") {
                  appendStreamText(streamString(data.token, ""));
                } else if (type === "reasoning") {
                  setStreamLog((prev) => [
                    ...prev,
                    streamString(data.token, ""),
                  ]);
                } else if (
                  [
                    "skill_selected",
                    "tool_started",
                    "tool_result",
                    "proposal",
                    "error",
                  ].includes(type)
                ) {
                  appendStreamEvent(type, data);
                }
              },
              () => {
                abortRef.current = null;
                resolve();
              },
              (err) => {
                abortRef.current = null;
                reject(err);
              },
            );
          });
          if (!isCurrent()) return null;
          const updated = await refresh(s.id);
          return updated.id;
        } else {
          await sendCopilotMessage(s.id, trimmed);
          if (!isCurrent()) return null;
          const updated = await refresh(s.id);
          return updated.id;
        }
      } catch (e) {
        if (isCurrent()) {
          setError(e instanceof Error ? e.message : "发送失败");
        }
        return null;
      } finally {
        if (isCurrent()) setBusy(false);
      }
    },
    [appendStreamEvent, appendStreamText, appendUserMessage, ensureSession, refresh, resetStream],
  );

  /** Create session with goal, send first message, return session id (for Home → Copilot handoff). */
  const startConversation = useCallback(
    async (goal: string) => {
      const trimmed = goal.trim();
      if (!trimmed) return null;
      setError(undefined);
      setBusy(true);
      resetStream();
      const requestId = ++requestIdRef.current;
      const isCurrent = () => requestIdRef.current === requestId;
      try {
        const s = await createCopilotSession(trimmed, sessionOptions);
        if (!isCurrent()) return null;
        setSession(s);
        await new Promise<void>((resolve, reject) => {
          abortRef.current = streamCopilotMessage(
            s.id,
            trimmed,
            (type, data) => {
              if (!isCurrent()) return;
              if (type === "token") {
                appendStreamText(streamString(data.token, ""));
              } else if (type === "reasoning") {
                setStreamLog((prev) => [
                  ...prev,
                  streamString(data.token, ""),
                ]);
              } else if (
                [
                  "skill_selected",
                  "tool_started",
                  "tool_result",
                  "proposal",
                  "error",
                ].includes(type)
              ) {
                appendStreamEvent(type, data);
              }
            },
            () => {
              abortRef.current = null;
              resolve();
            },
            (err) => {
              abortRef.current = null;
              reject(err);
            },
          );
        });
        if (!isCurrent()) return null;
        return s.id;
      } catch (e) {
        if (isCurrent()) {
          setError(e instanceof Error ? e.message : "发送失败");
        }
        return null;
      } finally {
        if (isCurrent()) setBusy(false);
      }
    },
    [appendStreamEvent, appendStreamText, resetStream, sessionOptions],
  );

  return {
    session,
    setSession,
    busy,
    error,
    setError,
    streamLog,
    streamEvents,
    streamText,
    setStreamLog,
    loadingSession,
    refresh,
    ensureSession,
    send,
    startConversation,
    appendUserMessage,
    cancel,
  };
}
