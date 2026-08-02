import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { openProductFeedback } from "@/lib/uiFeedback";
import { sendWorkflowChat } from "@/api/workflowChat";
import { useChatStore } from "@/stores/chatStore";
import { useWorkflowStore } from "@/stores/workflowStore";
import { ScrollAreaFill } from "@/components/ui/scroll-area";
import { ChatComposer } from "./ChatComposer";
import { ChatMessageList } from "./ChatMessageList";

export function ChatPanel({
  workflowTitle,
}: {
  workflowTitle?: string;
}) {
  const { t } = useTranslation("workflows");
  const { t: tc } = useTranslation("common");
  const { messages, addMessage } = useChatStore();
  const workflow = useWorkflowStore((s) => s.workflow);
  const applyWorkflowDraft = useWorkflowStore((s) => s.applyWorkflowDraft);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const scrollEndRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const stop = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setBusy(false);
  }, []);

  const send = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || busy) return;

      addMessage({
        id: `u-${Date.now()}`,
        sender: "user",
        timestamp: Date.now(),
        content: trimmed,
      });
      setInput("");
      setBusy(true);

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const history = messages.slice(-12).map((message) => ({
          role: message.sender === "ai" ? ("assistant" as const) : ("user" as const),
          content: message.content,
          interaction: message.interaction,
        }));
        const res = await sendWorkflowChat(trimmed, workflow, history);
        if (controller.signal.aborted) return;
        addMessage({
          id: `a-${Date.now()}`,
          sender: "ai",
          timestamp: Date.now(),
          content: res.reply,
          interaction: res.interaction,
        });
        if (res.updatedWorkflow) applyWorkflowDraft(res.updatedWorkflow);
      } catch (e) {
        if (controller.signal.aborted) return;
        toast.error(e instanceof Error ? e.message : tc("sendFailed"));
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
          setBusy(false);
        }
      }
    },
    [addMessage, applyWorkflowDraft, busy, messages, tc, workflow],
  );

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, busy]);

  useEffect(() => {
    return useWorkflowStore.subscribe((state, prevState) => {
      if (!state.pendingPrompt || state.pendingPrompt === prevState.pendingPrompt) {
        return;
      }
      const text = useWorkflowStore.getState().takePendingPrompt();
      if (text.trim()) {
        void send(text);
      }
    });
  }, [send]);

  return (
    <div className="relative flex min-h-0 flex-1 flex-col bg-[var(--surface-container)] dark:bg-[var(--surface-container)]">
      <div className="hidden h-12 shrink-0 items-center gap-2 bg-white px-4 md:flex dark:bg-background">
        <p className="flex-1 truncate text-sm font-normal text-gray-900 dark:text-foreground">
          {workflowTitle}
        </p>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="relative shrink-0 shadow-none"
          aria-label={tc("feedback")}
          onClick={openProductFeedback}
        >
          <i className="far fa-comment-smile" aria-hidden />
          <span>{tc("feedback")}</span>
        </Button>
      </div>

      <div className="relative flex min-h-0 flex-1 flex-col">
        <ScrollAreaFill className="absolute inset-0 [scrollbar-gutter:stable]">
          <ChatMessageList
            messages={messages}
            busy={busy}
            onExampleSelect={(label) => {
              setInput(label);
              void send(label);
            }}
            onInteractionSelect={(label) => void send(label)}
          />
          <div ref={scrollEndRef} className="h-0" />
        </ScrollAreaFill>

        <ChatComposer
          value={input}
          onChange={setInput}
          busy={busy}
          placeholder={t("enterText")}
          onSend={() => void send(input)}
          onStop={busy ? stop : undefined}
        />
      </div>
    </div>
  );
}
