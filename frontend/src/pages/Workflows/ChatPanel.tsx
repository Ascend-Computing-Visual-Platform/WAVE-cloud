<<<<<<< Updated upstream
﻿import { useCallback, useEffect, useRef, useState } from "react";

import ReactMarkdown from "react-markdown";

import remarkGfm from "remark-gfm";

import { toast } from "sonner";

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
    <div className="w-full rounded-lg border border-gray-200 bg-white transition-all focus-within:border-purple-300 focus-within:ring-4 focus-within:ring-violet-100">
      <div className="flex flex-col gap-3 p-4">
        <div className="relative">
          <textarea
            ref={textareaRef}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            aria-label="Chat message"
            rows={1}
            className="relative w-full resize-none border-none bg-transparent p-0 font-sans text-base text-gray-900 placeholder:font-light placeholder:text-gray-400 focus:outline-none focus:ring-0"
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
              className="btn2 xxsmall flex !h-6 items-center gap-1 rounded-full !border-transparent !bg-gray-100 px-2 text-[11px] font-medium !text-gray-700 hover:!bg-gray-200"
            >
              <i className="far fa-bolt text-[11px]" />
              <span className="text-[11px] font-medium">Agent</span>
              <i className="far fa-chevron-down scale-75 text-[10px] text-gray-400 opacity-75" />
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
  onToggleChat,
}: {
  workflowTitle?: string;
  onToggleChat?: () => void;
}) {
  const { messages, addMessage } = useChatStore();
=======
import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { toast } from "sonner";
import { sendWorkflowChat } from "@/api/workflowChat";
import { useChatStore } from "@/stores/chatStore";
import { useWorkflowStore } from "@/stores/workflowStore";

export function ChatPanel() {
  const { messages, addMessage, clearMessages } = useChatStore();
>>>>>>> Stashed changes
  const workflow = useWorkflowStore((s) => s.workflow);
  const setWorkflow = useWorkflowStore((s) => s.setWorkflow);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
<<<<<<< Updated upstream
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
    <div className="flex h-full min-h-0 w-full min-w-[280px] flex-col bg-white">
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-gray-200 bg-white px-4">
        <p className="min-w-0 flex-1 truncate text-sm font-normal text-gray-900">
          {workflowTitle}
        </p>
        <button
          type="button"
          className="btn2 small ghost relative shrink-0"
          aria-label="Feedback"
        >
          <i className="far fa-face-smile" />
          <span className="hidden lg:inline">Feedback</span>
        </button>
        {onToggleChat && (
          <button
            type="button"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-700"
            aria-label="Collapse sidebar"
            onClick={onToggleChat}
          >
            <i className="fas fa-table-columns text-sm" />
          </button>
        )}
      </div>

      <div className="relative flex min-h-0 flex-1 flex-col">
        <div className={`absolute inset-0 overflow-y-auto [scrollbar-gutter:stable] ${showExamples ? "pb-6" : "pb-28"}`}>
          <div className="mx-auto flex min-h-full min-w-0 max-w-3xl flex-col px-4 pb-28 pt-6">
            {showExamples ? (
              <div className="flex min-h-full flex-1 flex-col items-center justify-center py-8">
                <div className="flex w-full max-w-sm flex-col items-center">
                  <h3 className="mb-2 text-xl font-semibold text-gray-800">
                    What should we build?
                  </h3>
                  <p className="mb-8 text-[13px] text-gray-500">
                    Try one of these examples to get started.
                  </p>
                  <div className="flex w-full flex-col gap-2">
                    {STARTER_EXAMPLES.map((ex) => (
                      <button
                        key={ex.label}
                        type="button"
                        className="flex w-full items-center gap-3 rounded-xl border border-gray-200 bg-white px-4 py-3 text-left text-[13px] text-gray-700 transition-colors hover:bg-gray-50"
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
                        ? "ml-8 bg-violet-50 text-gray-900"
                        : "mr-8 bg-gray-50 text-gray-800"
                    }`}
                  >
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                      {m.content}
                    </ReactMarkdown>
                  </div>
                ))}
                {busy && (
                  <div className="mr-8 rounded-lg bg-gray-50 px-3 py-2 text-sm text-gray-500">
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
          <div className="pointer-events-auto bg-white">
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
=======

  async function onSend() {
    const text = input.trim();
    if (!text) return;
    const userMsg = {
      id: `u-${Date.now()}`,
      sender: "user" as const,
      timestamp: Date.now(),
      content: text,
    };
    addMessage(userMsg);
    setInput("");
    setBusy(true);
    try {
      const res = await sendWorkflowChat(text, workflow);
      addMessage({
        id: `a-${Date.now()}`,
        sender: "ai",
        timestamp: Date.now(),
        content: res.reply,
        workflow_update: res.updatedWorkflow,
      });
      if (res.updatedWorkflow) setWorkflow(res.updatedWorkflow);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "发送失败");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex h-full flex-col border-r border-[var(--color-border)] bg-[var(--color-bg-sidebar)]">
      <div className="flex items-center justify-between border-b border-[var(--color-border)] px-4 py-3">
        <h2 className="text-sm font-semibold text-[var(--color-text)]">工作流助手</h2>
        <button
          type="button"
          className="text-xs text-[var(--color-text-muted)] hover:text-[var(--color-brand)]"
          onClick={() => clearMessages()}
        >
          清除对话
        </button>
      </div>
      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {messages.length === 0 && (
          <p className="text-sm text-[var(--color-text-muted)]">
            描述你想构建的检测/过滤流水线，AI 会更新右侧画布。
          </p>
        )}
        {messages.map((m) => (
          <div
            key={m.id}
            className={`rounded-[var(--radius-md)] px-3 py-2 text-sm ${
              m.sender === "user"
                ? "ml-8 bg-[var(--color-brand)] text-white"
                : "mr-8 border border-[var(--color-border)] bg-white text-[var(--color-text)]"
            }`}
          >
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{m.content}</ReactMarkdown>
            {m.workflow_update ? (
              <p className="mt-2 text-xs opacity-80">已同步工作流更新</p>
            ) : null}
          </div>
        ))}
      </div>
      <div className="border-t border-[var(--color-border)] p-3">
        <textarea
          className="w-full resize-none rounded-[var(--radius-sm)] border border-[var(--color-border)] px-3 py-2 text-sm"
          rows={3}
          placeholder="输入消息… (Enter 发送, Shift+Enter 换行)"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void onSend();
            }
          }}
        />
        <button
          type="button"
          disabled={busy}
          className="mt-2 w-full rounded-[var(--radius-sm)] bg-[var(--color-brand)] px-3 py-2 text-sm text-white hover:bg-[var(--color-brand-hover)] disabled:opacity-50"
          onClick={() => void onSend()}
        >
          {busy ? "发送中…" : "发送"}
        </button>
>>>>>>> Stashed changes
      </div>
    </div>
  );
}
