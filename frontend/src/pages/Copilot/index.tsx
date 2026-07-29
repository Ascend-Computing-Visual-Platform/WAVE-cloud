import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { approveCopilotAction } from "@/api/copilot";
import { AgentChatLayout } from "@/components/agent/AgentChatLayout";
import { useCopilotSend } from "@/hooks/useCopilotSend";

export function CopilotPage() {
  const navigate = useNavigate();
  const [search, setSearch] = useSearchParams();
  const sessionIdFromUrl = search.get("session");
  const {
    session,
    setSession,
    busy,
    error,
    streamLog,
    streamText,
    loadingSession,
    send,
    cancel,
  } = useCopilotSend(sessionIdFromUrl);

  const [input, setInput] = useState("");
  const [approveBusy, setApproveBusy] = useState(false);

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
    cancel();
    setSession(null);
    setInput("");
    void navigate("/copilot", { replace: true });
  }

  function onSelectSession(id: string) {
    void navigate(`/copilot?session=${encodeURIComponent(id)}`);
  }

  async function onApprove(approved: boolean, comment?: string) {
    if (!session?.pending_action) return;
    setApproveBusy(true);
    try {
      const res = await approveCopilotAction(
        session.id,
        session.pending_action.id,
        approved,
        comment,
      );
      setSession(res.session);
    } catch (e) {
      console.error(e);
    } finally {
      setApproveBusy(false);
    }
  }

  function onAnswer(answer: string) {
    void onApprove(true, answer);
  }

  return (
    <AgentChatLayout
      session={session}
      streamLog={streamLog}
      streamText={streamText}
      busy={busy}
      error={error}
      loading={loadingSession}
      input={input}
      onInputChange={setInput}
      onSend={() => void onSend()}
      onStop={cancel}
      onNewChat={onNewChat}
      onSelectSession={onSelectSession}
      onApprove={() => void onApprove(true)}
      onReject={() => void onApprove(false)}
      onAnswer={onAnswer}
      approveBusy={approveBusy}
    />
  );
}
