import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { approveCopilotAction } from "@/api/copilot";
import { AgentChatLayout } from "@/components/agent/AgentChatLayout";
import { useCopilotSend } from "@/hooks/useCopilotSend";
import { allowedCopilotNavigationPath } from "@/lib/copilotNavigation";

export function CopilotPage() {
  const navigate = useNavigate();
  const [search, setSearch] = useSearchParams();
  const sessionIdFromUrl = search.get("session");
  const {
    session,
    replaceSession,
    resetConversation,
    busy,
    error,
    streamLog,
    loadingSession,
    annotationState,
    liveEvents,
    send,
    cancel,
  } = useCopilotSend(sessionIdFromUrl);

  const [input, setInput] = useState("");
  const [approveBusy, setApproveBusy] = useState(false);
  const lastNavigation = useRef<string | null>(null);

  useEffect(() => {
    lastNavigation.current = null;
  }, [session?.id]);

  useEffect(() => {
    const path = annotationState?.navigation?.path;
    if (!path || path === lastNavigation.current) return;
    lastNavigation.current = path;
    const destination = allowedCopilotNavigationPath(path);
    if (destination) void navigate(destination);
  }, [annotationState?.navigation?.path, navigate]);

  async function onSend() {
    const text = input.trim();
    if (!text) return;
    setInput("");
    const id = await send(text);
    if (id && id !== sessionIdFromUrl) {
      setSearch({ session: id });
    }
  }

  function onNewChat() {
    resetConversation();
    setInput("");
    void navigate("/copilot", { replace: true });
  }

  function onSelectSession(id: string) {
    void navigate(`/copilot?session=${encodeURIComponent(id)}`);
  }

  async function onApprove(input: { editedArguments?: Record<string, unknown>; comment?: string }) {
    if (!session?.pending_action) return;
    setApproveBusy(true);
    try {
      const res = await approveCopilotAction(
        session.id,
        session.pending_action.id,
        { approved: true, ...input },
      );
      replaceSession(res.session);
    } catch (e) {
      console.error(e);
    } finally {
      setApproveBusy(false);
    }
  }

  async function onReject(comment?: string) {
    if (!session?.pending_action) return;
    setApproveBusy(true);
    try {
      const res = await approveCopilotAction(
        session.id,
        session.pending_action.id,
        { approved: false, ...(comment ? { comment } : {}) },
      );
      replaceSession(res.session);
    } catch (e) {
      console.error(e);
    } finally {
      setApproveBusy(false);
    }
  }

  async function onRespond(response: string) {
    if (!session?.pending_action) return;
    setApproveBusy(true);
    try {
      const res = await approveCopilotAction(session.id, session.pending_action.id, { response });
      replaceSession(res.session);
    } catch (e) {
      console.error(e);
    } finally {
      setApproveBusy(false);
    }
  }

  return (
    <AgentChatLayout
      session={session}
      streamLog={streamLog}
      busy={busy}
      error={error}
      loading={loadingSession}
      input={input}
      onInputChange={setInput}
      onSend={() => void onSend()}
      onStop={cancel}
      onNewChat={onNewChat}
      onSelectSession={onSelectSession}
      onApprove={(input) => void onApprove(input)}
      onReject={(comment) => void onReject(comment)}
      onRespond={(response) => void onRespond(response)}
      approveBusy={approveBusy}
      annotationState={annotationState}
      liveEvents={liveEvents}
    />
  );
}
