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

/**
 * Session state is only authoritative while both of these values match the
 * asynchronous operation that produced it.  A generation changes whenever a
 * conversation or turn is abandoned, so an old request cannot regain control
 * after its abort handler or refresh resolves late.
 */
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
  const persistedAnnotationStateRef = useRef<CopilotAnnotationState | null>(null);
  const generationRef = useRef(0);
  const activeSessionIdRef = useRef<string | null>(initialSessionId ?? null);
  const sessionRef = useRef<CopilotSessionDetail | null>(null);

  const isCurrent = useCallback((generation: number, sessionId: string | null) => (
    generationRef.current === generation && activeSessionIdRef.current === sessionId
  ), []);

  const commitSession = useCallback((
    next: CopilotSessionDetail,
    generation: number,
    expectedSessionId: string,
  ) => {
    if (!isCurrent(generation, expectedSessionId) || next.id !== expectedSessionId) return false;
    sessionRef.current = next;
    persistedAnnotationStateRef.current = next.annotation_state ?? null;
    setSession(next);
    setAnnotationState(persistedAnnotationStateRef.current);
    setError(undefined);
    return true;
  }, [isCurrent]);

  const replaceSession = useCallback((next: CopilotSessionDetail) => {
    const generation = generationRef.current;
    const activeSessionId = activeSessionIdRef.current;
    if (activeSessionId && activeSessionId !== next.id) return false;
    if (!activeSessionId) activeSessionIdRef.current = next.id;
    return commitSession(next, generation, next.id);
  }, [commitSession]);

  const transitionTo = useCallback((nextSessionId: string | null) => {
    // Invalidate before finishing the prior stream: resolving its promise must
    // not allow its continuation to refresh or replace the next conversation.
    const generation = generationRef.current + 1;
    generationRef.current = generation;
    abortRef.current?.();
    abortRef.current = null;
    finishStreamRef.current?.();
    finishStreamRef.current = null;
    activeSessionIdRef.current = nextSessionId;
    sessionRef.current = null;
    persistedAnnotationStateRef.current = null;
    setSession(null);
    setAnnotationState(null);
    setLiveEvents([]);
    setStreamLog([]);
    setError(undefined);
    setBusy(false);
    setLoadingSession(nextSessionId !== null);
    return generation;
  }, []);

  const resetConversation = useCallback(() => {
    transitionTo(null);
  }, [transitionTo]);

  const cancel = useCallback(() => {
    const generation = generationRef.current + 1;
    generationRef.current = generation;
    abortRef.current?.();
    abortRef.current = null;
    finishStreamRef.current?.();
    finishStreamRef.current = null;
    setLiveEvents([]);
    setAnnotationState(persistedAnnotationStateRef.current);
    setBusy(false);
  }, []);

  const refresh = useCallback(async (id: string, generation = generationRef.current) => {
    if (!isCurrent(generation, id)) return null;
    const next = await getCopilotSession(id);
    return commitSession(next, generation, id) ? next : null;
  }, [commitSession, isCurrent]);

  const retryCurrentSessionLoad = useCallback(async () => {
    const sessionId = activeSessionIdRef.current;
    const generation = generationRef.current;
    if (!sessionId || sessionRef.current || !isCurrent(generation, sessionId)) return null;
    setError(undefined);
    setLoadingSession(true);
    try {
      const next = await getCopilotSession(sessionId);
      return commitSession(next, generation, sessionId) ? next : null;
    } catch (e) {
      if (isCurrent(generation, sessionId)) {
        setError(e instanceof Error ? e.message : "加载会话失败");
      }
      return null;
    } finally {
      if (isCurrent(generation, sessionId)) setLoadingSession(false);
    }
  }, [commitSession, isCurrent]);

  useEffect(() => {
    const targetSessionId = initialSessionId ?? null;
    const isAlreadyLoaded = activeSessionIdRef.current === targetSessionId
      && (targetSessionId === null || sessionRef.current?.id === targetSessionId);
    if (isAlreadyLoaded) return;

    const generation = transitionTo(targetSessionId);
    if (!targetSessionId) return;
    void (async () => {
      try {
        const next = await getCopilotSession(targetSessionId);
        commitSession(next, generation, targetSessionId);
      } catch (e) {
        if (isCurrent(generation, targetSessionId)) {
          setError(e instanceof Error ? e.message : "加载会话失败");
        }
      } finally {
        if (isCurrent(generation, targetSessionId)) setLoadingSession(false);
      }
    })();
  }, [commitSession, initialSessionId, isCurrent, transitionTo]);

  const ensureSession = useCallback(async (goal?: string, generation = generationRef.current) => {
    const existing = sessionRef.current;
    if (existing) return isCurrent(generation, existing.id) ? existing : null;
    if (!isCurrent(generation, null)) return null;
    const next = await createCopilotSession(goal);
    if (!isCurrent(generation, null)) return null;
    activeSessionIdRef.current = next.id;
    return commitSession(next, generation, next.id) ? next : null;
  }, [commitSession, isCurrent]);

  const appendUserMessage = useCallback((text: string, generation = generationRef.current) => {
    const current = sessionRef.current;
    if (!current || !isCurrent(generation, current.id)) return;
    const next = {
      ...current,
      messages: [...current.messages, {
        id: `local-${Date.now()}`,
        role: "user" as const,
        content: { text },
      }],
    };
    sessionRef.current = next;
    setSession(next);
  }, [isCurrent]);

  const acceptEvent = useCallback((
    event: CopilotSseEvent,
    generation: number,
    sessionId: string,
  ) => {
    if (!isCurrent(generation, sessionId)) return;
    setLiveEvents((previous) => [...previous, event]);
    setStreamLog((previous) => [...previous, eventSummary(event)]);
    setAnnotationState((previous) => reduceCopilotEvent(previous, event));
  }, [isCurrent]);

  const streamTurn = useCallback(async (
    current: CopilotSessionDetail,
    text: string,
    context: CopilotTurnContext | undefined,
    generation: number,
  ) => {
    if (!isCurrent(generation, current.id)) return;
    await new Promise<void>((resolve, reject) => {
      const finish = () => {
        if (isCurrent(generation, current.id)) {
          abortRef.current = null;
          finishStreamRef.current = null;
        }
        resolve();
      };
      finishStreamRef.current = finish;
      abortRef.current = streamCopilotMessage(
        current.id,
        text,
        context,
        (event) => acceptEvent(event, generation, current.id),
        finish,
        (streamError) => {
          if (!isCurrent(generation, current.id)) {
            resolve();
            return;
          }
          abortRef.current = null;
          finishStreamRef.current = null;
          reject(streamError);
        },
      );
    });
    if (isCurrent(generation, current.id)) await refresh(current.id, generation);
  }, [acceptEvent, isCurrent, refresh]);

  const send = useCallback(async (
    text: string,
    options?: { stream?: boolean; goal?: string; context?: CopilotTurnContext },
  ) => {
    const trimmed = text.trim();
    if (!trimmed) return null;
    const generation = generationRef.current;
    const targetSessionId = activeSessionIdRef.current;
    if (!isCurrent(generation, targetSessionId)) return null;
    setError(undefined);
    setBusy(true);
    setStreamLog([]);
    setLiveEvents([]);
    try {
      const current = await ensureSession(options?.goal, generation);
      if (!current || !isCurrent(generation, current.id)) return null;
      appendUserMessage(trimmed, generation);
      if (options?.stream !== false) {
        await streamTurn(current, trimmed, options?.context, generation);
      } else {
        await sendCopilotMessage(current.id, trimmed, options?.context);
        if (isCurrent(generation, current.id)) await refresh(current.id, generation);
      }
      return isCurrent(generation, current.id) ? current.id : null;
    } catch (e) {
      if (isCurrent(generation, activeSessionIdRef.current)) {
        setError(e instanceof Error ? e.message : "发送失败");
      }
      return null;
    } finally {
      if (isCurrent(generation, activeSessionIdRef.current)) setBusy(false);
    }
  }, [appendUserMessage, ensureSession, isCurrent, refresh, streamTurn]);

  const startConversation = useCallback(async (goal: string) => {
    const trimmed = goal.trim();
    if (!trimmed) return null;
    const generation = transitionTo(null);
    setError(undefined);
    setBusy(true);
    try {
      const current = await ensureSession(trimmed, generation);
      if (!current || !isCurrent(generation, current.id)) return null;
      await streamTurn(current, trimmed, undefined, generation);
      return isCurrent(generation, current.id) ? current.id : null;
    } catch (e) {
      if (isCurrent(generation, activeSessionIdRef.current)) {
        setError(e instanceof Error ? e.message : "发送失败");
      }
      return null;
    } finally {
      if (isCurrent(generation, activeSessionIdRef.current)) setBusy(false);
    }
  }, [ensureSession, isCurrent, streamTurn, transitionTo]);

  return {
    session,
    setSession: replaceSession,
    replaceSession,
    resetConversation,
    busy,
    error,
    setError,
    streamLog,
    setStreamLog,
    liveEvents,
    setLiveEvents,
    annotationState,
    loadingSession,
    retryCurrentSessionLoad,
    refresh,
    ensureSession,
    send,
    startConversation,
    appendUserMessage,
    cancel,
  };
}
