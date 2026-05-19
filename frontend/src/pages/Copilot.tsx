import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  approveCopilotAction,
  createCopilotSession,
  getCopilotSession,
  sendCopilotMessage,
  streamCopilotMessage,
} from "@/api/copilot";
import { ApprovalCard } from "@/components/copilot/ApprovalCard";
import { PlanCard } from "@/components/copilot/PlanCard";
import type { CopilotMessageItem, CopilotSessionDetail } from "@/types/api";

export function CopilotPage() {
  const [session, setSession] = useState<CopilotSessionDetail | null>(null);
  const [input, setInput] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [streamLog, setStreamLog] = useState<string[]>([]);
  const bottomRef = useRef<HTMLDivElement>(null);

  const refresh = useCallback(async (id: string) => {
    const s = await getCopilotSession(id);
    setSession(s);
    return s;
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [session?.messages, streamLog]);

  async function ensureSession() {
    if (session) return session;
    const s = await createCopilotSession();
    setSession(s);
    return s;
  }

  async function onSend() {
    const text = input.trim();
    if (!text) return;
    setError(undefined);
    setBusy(true);
    setStreamLog([]);
    try {
      const s = await ensureSession();
      setInput("");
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

      const useStream = true;
      if (useStream) {
        await new Promise<void>((resolve, reject) => {
          streamCopilotMessage(
            s.id,
            text,
            (type, data) => {
              const msg =
                (data.message as string) ||
                (data.summary as string) ||
                `${type}: ${JSON.stringify(data).slice(0, 120)}`;
              setStreamLog((prev) => [...prev, msg]);
            },
            () => resolve(),
            reject,
          );
        });
        await refresh(s.id);
      } else {
        await sendCopilotMessage(s.id, text);
        await refresh(s.id);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "发送失败");
    } finally {
      setBusy(false);
    }
  }

  async function onApprove(approved: boolean) {
    if (!session?.pending_action) return;
    setBusy(true);
    setError(undefined);
    try {
      const res = await approveCopilotAction(
        session.id,
        session.pending_action.id,
        approved,
      );
      setSession(res.session);
    } catch (e) {
      setError(e instanceof Error ? e.message : "审批失败");
    } finally {
      setBusy(false);
    }
  }

  const pending = session?.pending_action;
  const jobId = session?.job_id;

  return (
    <div className="flex h-[calc(100vh-8rem)] flex-col gap-4 lg:flex-row">
      <div className="flex min-w-0 flex-1 flex-col rounded-xl border border-white/10 bg-zinc-900/50">
        <div className="border-b border-white/10 px-4 py-3">
          <h1 className="text-lg font-semibold text-white">AI 助手（Copilot）</h1>
          <p className="mt-1 text-xs text-zinc-400">
            一句话完成数据集选择、训练与压缩配置；敏感操作需您批准。与训练边车 Agent 不同。
          </p>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {!session && (
            <p className="text-sm text-zinc-500">输入目标开始对话，将自动创建会话。</p>
          )}
          {session?.messages.map((m) => (
            <div
              key={m.id}
              className={`rounded-lg px-3 py-2 text-sm ${
                m.role === "user"
                  ? "ml-8 bg-indigo-900/40 text-indigo-100"
                  : "mr-8 bg-zinc-800 text-zinc-200"
              }`}
            >
              {(m.content.text as string) || JSON.stringify(m.content)}
            </div>
          ))}
          {streamLog.map((line, i) => (
            <div key={`stream-${i}`} className="mr-8 text-xs text-zinc-500">
              {line}
            </div>
          ))}
          {pending && (
            <ApprovalCard
              action={pending}
              busy={busy}
              onApprove={() => void onApprove(true)}
              onReject={() => void onApprove(false)}
            />
          )}
          <div ref={bottomRef} />
        </div>

        {error && (
          <div className="mx-4 mb-2 rounded bg-red-950/50 px-3 py-2 text-sm text-red-200">
            {error}
          </div>
        )}

        <div className="flex gap-2 border-t border-white/10 p-4">
          <input
            className="min-w-0 flex-1 rounded-md bg-zinc-950 px-3 py-2 text-sm text-white ring-1 ring-white/10"
            placeholder="例如：用最新数据集训 10 个 epoch，量化后迁移云端"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void onSend();
              }
            }}
            disabled={busy || session?.status === "waiting_approval"}
          />
          <button
            type="button"
            className="rounded-md bg-indigo-600 px-4 py-2 text-sm text-white hover:bg-indigo-500 disabled:opacity-50"
            disabled={busy || session?.status === "waiting_approval"}
            onClick={() => void onSend()}
          >
            发送
          </button>
        </div>
      </div>

      <aside className="w-full shrink-0 space-y-4 lg:w-80">
        <PlanCard pipelineConfig={session?.pipeline_config ?? {}} />
        {jobId && (
          <div className="rounded-lg border border-white/10 bg-zinc-900/80 p-4 text-sm">
            <div className="text-zinc-300">关联任务</div>
            <code className="mt-1 block break-all text-xs text-zinc-400">{jobId}</code>
            <div className="mt-3 flex flex-col gap-2">
              <Link
                className="text-indigo-400 hover:text-indigo-300"
                to={`/train/monitor?job=${encodeURIComponent(jobId)}`}
              >
                打开训练监控 →
              </Link>
              <Link className="text-indigo-400 hover:text-indigo-300" to="/jobs">
                任务与迁移 →
              </Link>
            </div>
          </div>
        )}
        <div className="text-xs text-zinc-500">
          状态：{session?.status ?? "—"}
          {session?.status === "waiting_approval" && " · 请处理左侧审批卡片"}
        </div>
      </aside>
    </div>
  );
}
