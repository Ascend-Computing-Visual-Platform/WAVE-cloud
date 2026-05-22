import { useCallback, useEffect, useRef, useState } from "react";

import ReactMarkdown from "react-markdown";

import remarkGfm from "remark-gfm";

import { toast } from "sonner";
import { openProductFeedback } from "@/lib/uiFeedback";

import { sendWorkflowChat } from "@/api/workflowChat";

import { useChatStore } from "@/stores/chatStore";

import { useWorkflowStore } from "@/stores/workflowStore";

const STARTER_EXAMPLES = [
  { icon: "fa-envelope", label: "Email me if >3 objects are detected" },
  { icon: "fa-font", label: "Show the number of detections on the image" },
  { icon: "fa-arrows-left-right", label: "Track and count detections crossing a line" },
  { icon: "fa-code", label: "Run this workflow in my React app" },
] as const;

function ChatComposer({
  value,
  onChange,
  onSend,
  busy,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  onSend: () => void;
  busy: boolean;
  placeholder: string;
}) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 240)}px`;
  }, [value]);

  return (
    <div className="w-full rounded-lg border border-border bg-background transition-all focus-within:border-purple-300 focus-within:ring-4 focus-within:ring-violet-100">
      <div className="flex flex-col gap-3 p-4">
        <div className="relative">
          <textarea
            ref={textareaRef}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            aria-label="Chat message"
            rows={1}
            className="relative w-full resize-none border-none bg-transparent p-0 font-sans text-base text-foreground placeholder:font-light placeholder:text-muted-foreground focus:outline-none focus:ring-0"
            style={{ minHeight: 40 }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                onSend();
              }
            }}
          />
        </div>
        <div className="flex items-center">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              className="btn2 xxsmall flex !h-6 items-center gap-1 rounded-full !border-transparent !bg-muted px-2 text-[11px] font-medium !text-foreground hover:!bg-muted"
              onClick={() => toast.info("当前为工作流 Agent 模式，将自动更新画布步骤")}
            >
              <i className="far fa-bolt text-[11px]" />
              <span className="text-[11px] font-medium">Agent</span>
              <i className="far fa-chevron-down scale-75 text-[10px] text-muted-foreground opacity-75" />
            </button>
          </div>
          <div className="ml-auto flex items-center gap-1">
            <button
              type="button"
              className="btn2 small primary circle relative"
              disabled={busy || !value.trim()}
              aria-label="Send message"
              onClick={onSend}
            >
              <i className="fas fa-arrow-up" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ChatPanel({
  workflowTitle = "Custom Workflow",
}: {
  workflowTitle?: string;
}) {
  const { messages, addMessage } = useChatStore();
  const workflow = useWorkflowStore((s) => s.workflow);
  const setWorkflow = useWorkflowStore((s) => s.setWorkflow);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const send = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;

      addMessage({
        id: `u-${Date.now()}`,
        sender: "user",
        timestamp: Date.now(),
        content: trimmed,
      });
      setInput("");
      setBusy(true);

      try {
        const res = await sendWorkflowChat(trimmed, workflow);
        addMessage({
          id: `a-${Date.now()}`,
          sender: "ai",
          timestamp: Date.now(),
          content: res.reply,
        });
        if (res.updatedWorkflow) setWorkflow(res.updatedWorkflow);
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Send failed");
      } finally {
        setBusy(false);
      }
    },
    [addMessage, setWorkflow, workflow],
  );

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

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

  const showExamples = messages.length === 0;

  return (
    <div className="flex h-full min-h-0 w-full min-w-[280px] flex-col bg-background">
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border bg-background px-4">
        <p className="min-w-0 flex-1 truncate text-sm font-normal text-foreground">
          {workflowTitle}
        </p>
        <button
          type="button"
          className="btn2 small ghost relative shrink-0"
          aria-label="Feedback"
          onClick={openProductFeedback}
        >
          <i className="far fa-face-smile" />
          <span className="hidden lg:inline">Feedback</span>
        </button>
      </div>

      <div className="relative flex min-h-0 flex-1 flex-col">
        <div className={`absolute inset-0 overflow-y-auto [scrollbar-gutter:stable] ${showExamples ? "pb-6" : "pb-28"}`}>
          <div className="mx-auto flex min-h-full min-w-0 max-w-3xl flex-col px-4 pb-28 pt-6">
            {showExamples ? (
              <div className="flex min-h-full flex-1 flex-col items-center justify-center py-8">
                <div className="flex w-full max-w-sm flex-col items-center">
                  <h3 className="mb-2 text-xl font-semibold text-foreground">
                    What should we build?
                  </h3>
                  <p className="mb-8 text-[13px] text-muted-foreground">
                    Try one of these examples to get started.
                  </p>
                  <div className="flex w-full flex-col gap-2">
                    {STARTER_EXAMPLES.map((ex) => (
                      <button
                        key={ex.label}
                        type="button"
                        className="flex w-full items-center gap-3 rounded-xl border border-border bg-background px-4 py-3 text-left text-[13px] text-foreground transition-colors hover:bg-muted/50"
                        onClick={() => {
                          setInput(ex.label);
                          void send(ex.label);
                        }}
                      >
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-purple-50 text-purple-600">
                          <i className={`far ${ex.icon} text-sm`} aria-hidden="true" />
                        </div>
                        <span className="flex-1 font-medium leading-snug">
                          {ex.label}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-4 py-2">
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className={`rounded-lg px-3 py-2 text-sm ${
                      m.sender === "user"
                        ? "ml-8 bg-violet-50 text-foreground"
                        : "mr-8 bg-muted/50 text-foreground"
                    }`}
                  >
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                      {m.content}
                    </ReactMarkdown>
                  </div>
                ))}
                {busy && (
                  <div className="mr-8 rounded-lg bg-muted/50 px-3 py-2 text-sm text-muted-foreground">
                    <i className="fas fa-spinner animate-spin mr-2" />
                    Thinking...
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>
            )}
          </div>
        </div>

        <div className="pointer-events-none absolute bottom-0 left-0 right-0 z-10">
          <div className="h-4 bg-gradient-to-t from-white to-transparent" />
          <div className="pointer-events-auto bg-background">
            <div className="mx-auto w-full max-w-[742px] px-4 pb-4 md:px-6 md:pb-8">
              <ChatComposer
                value={input}
                onChange={setInput}
                busy={busy}
                placeholder="Enter text..."
                onSend={() => void send(input)}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
