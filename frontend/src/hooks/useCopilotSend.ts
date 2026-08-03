import { useCallback, useEffect, useRef, useState } from "react";
import {
  createCopilotSession,
  getCopilotSession,
  sendCopilotMessage,
  streamCopilotMessage,
} from "@/api/copilot";
import { reduceCopilotEvent } from "@/lib/copilotEventState";
import type {
  CopilotAnnotationState,
  CopilotSessionDetail,
  CopilotSseEvent,
  CopilotTurnContext,
} from "@/types/api";

function eventSummary(event: CopilotSseEvent): string {
  if ("message" in event && typeof event.message === "string") return event.message;
  if ("summary" in event && typeof event.summary === "string") return event.summary;
  return event.type;
}

export function useCopilotSend(initialSessionId?: string | null) {
  const [session, setSession] = useState<CopilotSessionDetail | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [streamLog, setStreamLog] = useState<string[]>([]);
  const [liveEvents, setLiveEvents] = useState<CopilotSseEvent[]>([]);
  const [annotationState, setAnnotationState] = useState<CopilotAnnotationState | null>(null);
  const [loadingSession, setLoadingSession] = useState(!!initialSessionId);
  const abortRef = useRef<(() => void) | null>(null);
  const finishStreamRef = useRef<(() => void) | null>(null);
  const cancelledTurnRef = useRef(false);
  const persistedAnnotationStateRef = useRef<CopilotAnnotationState | null>(null);

  const setPersistedSession = useCallback((next: CopilotSessionDetail) => {
    persistedAnnotationStateRef.current = next.annotation_state ?? null;
    setSession(next);
    setAnnotationState(persistedAnnotationStateRef.current);
  }, []);

  const cancel = useCallback(() => {
    cancelledTurnRef.current = true;
    abortRef.current?.();
    abortRef.current = null;
    finishStreamRef.current?.();
    finishStreamRef.current = null;
    setLiveEvents([]);
    setAnnotationState(persistedAnnotationStateRef.current);
    setBusy(false);
  }, []);

  const refresh = useCallback(async (id: string) => {
    const next = await getCopilotSession(id);
    setPersistedSession(next);
    return next;
  }, [setPersistedSession]);

  useEffect(() => {
    if (!initialSessionId) return;
    let cancelled = false;
    void (async () => {
      try {
        const next = await getCopilotSession(initialSessionId);
        if (!cancelled) setPersistedSession(next);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "加载会话失败");
      } finally {
        if (!cancelled) setLoadingSession(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [initialSessionId, setPersistedSession]);

  const ensureSession = useCallback(async (goal?: string) => {
    if (session) return session;
    const next = await createCopilotSession(goal);
    setPersistedSession(next);
    return next;
  }, [session, setPersistedSession]);

  const appendUserMessage = useCallback((text: string) => {
    setSession((previous) => previous
      ? {
          ...previous,
          messages: [...previous.messages, {
            id: `local-${Date.now()}`,
            role: "user",
            content: { text },
          }],
        }
      : previous);
  }, []);

  const acceptEvent = useCallback((event: CopilotSseEvent) => {
    setLiveEvents((previous) => {
      const key = JSON.stringify(event);
      return previous.some((item) => JSON.stringify(item) === key) ? previous : [...previous, event];
    });
    setStreamLog((previous) => [...previous, eventSummary(event)]);
    setAnnotationState((previous) => reduceCopilotEvent(previous, event));
  }, []);

  const streamTurn = useCallback(async (
    current: CopilotSessionDetail,
    text: string,
    context?: CopilotTurnContext,
  ) => {
    await new Promise<void>((resolve, reject) => {
      finishStreamRef.current = resolve;
      abortRef.current = streamCopilotMessage(
        current.id,
        text,
        context,
        acceptEvent,
        () => {
          abortRef.current = null;
          finishStreamRef.current = null;
          resolve();
        },
        (streamError) => {
          abortRef.current = null;
          finishStreamRef.current = null;
          reject(streamError);
        },
      );
    });
    if (!cancelledTurnRef.current) await refresh(current.id);
  }, [acceptEvent, refresh]);

  const send = useCallback(async (
    text: string,
    options?: { stream?: boolean; goal?: string; context?: CopilotTurnContext },
  ) => {
    const trimmed = text.trim();
    if (!trimmed) return null;
    setError(undefined);
    setBusy(true);
    setStreamLog([]);
    setLiveEvents([]);
    cancelledTurnRef.current = false;
    try {
      const current = await ensureSession(options?.goal);
      appendUserMessage(trimmed);
      if (options?.stream !== false) {
        await streamTurn(current, trimmed, options?.context);
      } else {
        await sendCopilotMessage(current.id, trimmed, options?.context);
        await refresh(current.id);
      }
      return current.id;
    } catch (e) {
      setError(e instanceof Error ? e.message : "发送失败");
      return null;
    } finally {
      setBusy(false);
    }
  }, [appendUserMessage, ensureSession, refresh, streamTurn]);

  const startConversation = useCallback(async (goal: string) => {
    const trimmed = goal.trim();
    if (!trimmed) return null;
    setError(undefined);
    setBusy(true);
    setStreamLog([]);
    setLiveEvents([]);
    cancelledTurnRef.current = false;
    try {
      const current = await createCopilotSession(trimmed);
      setPersistedSession(current);
      await streamTurn(current, trimmed);
      return current.id;
    } catch (e) {
      setError(e instanceof Error ? e.message : "发送失败");
      return null;
    } finally {
      setBusy(false);
    }
  }, [setPersistedSession, streamTurn]);

  return {
    session,
    setSession,
    busy,
    error,
    setError,
    streamLog,
    setStreamLog,
    liveEvents,
    setLiveEvents,
    annotationState,
    loadingSession,
    refresh,
    ensureSession,
    send,
    startConversation,
    appendUserMessage,
    cancel,
  };
}
