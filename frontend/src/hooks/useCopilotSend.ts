import { useCallback, useEffect, useRef, useState } from "react";
import {
  createCopilotSession,
  getCopilotSession,
  sendCopilotMessage,
  streamCopilotMessage,
} from "@/api/copilot";
import type { CopilotMessageItem, CopilotSessionDetail } from "@/types/api";

export function useCopilotSend(initialSessionId?: string | null) {
  const [session, setSession] = useState<CopilotSessionDetail | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [streamLog, setStreamLog] = useState<string[]>([]);
  const [loadingSession, setLoadingSession] = useState(!!initialSessionId);
  const abortRef = useRef<(() => void) | null>(null);

  const cancel = useCallback(() => {
    abortRef.current?.();
    abortRef.current = null;
    setBusy(false);
  }, []);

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
      const s = await createCopilotSession(goal);
      setSession(s);
      return s;
    },
    [session],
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
              } as CopilotMessageItem,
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
      setStreamLog([]);
      try {
        const s = await ensureSession(options?.goal);
        appendUserMessage(trimmed);
        const useStream = options?.stream !== false;
        if (useStream) {
          await new Promise<void>((resolve, reject) => {
            abortRef.current = streamCopilotMessage(
              s.id,
              trimmed,
              (type, data) => {
                const msg =
                  (data.message as string) ||
                  (data.summary as string) ||
                  `${type}: ${JSON.stringify(data).slice(0, 120)}`;
                setStreamLog((prev) => [...prev, msg]);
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
          const updated = await refresh(s.id);
          return updated.id;
        } else {
          await sendCopilotMessage(s.id, trimmed);
          const updated = await refresh(s.id);
          return updated.id;
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : "发送失败");
        return null;
      } finally {
        setBusy(false);
      }
    },
    [appendUserMessage, ensureSession, refresh],
  );

  /** Create session with goal, send first message, return session id (for Home → Copilot handoff). */
  const startConversation = useCallback(
    async (goal: string) => {
      const trimmed = goal.trim();
      if (!trimmed) return null;
      setError(undefined);
      setBusy(true);
      setStreamLog([]);
      try {
        const s = await createCopilotSession(trimmed);
        setSession(s);
        await new Promise<void>((resolve, reject) => {
          abortRef.current = streamCopilotMessage(
            s.id,
            trimmed,
            (type, data) => {
              const msg =
                (data.message as string) ||
                (data.summary as string) ||
                `${type}: ${JSON.stringify(data).slice(0, 120)}`;
              setStreamLog((prev) => [...prev, msg]);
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
        return s.id;
      } catch (e) {
        setError(e instanceof Error ? e.message : "发送失败");
        return null;
      } finally {
        setBusy(false);
      }
    },
    [],
  );

  return {
    session,
    setSession,
    busy,
    error,
    setError,
    streamLog,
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
