import { useCallback, useEffect, useRef, useState } from "react";
import {
  agentChat,
  getAgentSession,
  listAgentProposals,
  listAgentSessions,
  approveProposal,
  rejectProposal,
} from "@/api/agent";
import type { AgentProposalItem, AgentSessionItem, ComputeTargetItem } from "@/types/agent";

// ---------------------------------------------------------------------------
// 消息类型
// ---------------------------------------------------------------------------

interface ChatMessage {
  role: "user" | "assistant" | "system";
  content: string;
  proposals?: { id: string; summary: string; status: string }[];
}

// ---------------------------------------------------------------------------
// Agent 页面
// ---------------------------------------------------------------------------

export function AgentPage() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [sessions, setSessions] = useState<AgentSessionItem[]>([]);
  const [proposals, setProposals] = useState<AgentProposalItem[]>([]);
  const [computeTarget, setComputeTarget] = useState<ComputeTargetItem | null>(
    null,
  );
  const [showProposals, setShowProposals] = useState(true);
  const [showSessions, setShowSessions] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // 自动滚动到底部
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // 加载会话列表（初始加载）
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const data = await listAgentSessions();
        if (!cancelled) setSessions(data);
      } catch {
        // 静默失败
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // 手动刷新会话列表
  const loadSessions = useCallback(async () => {
    try {
      const data = await listAgentSessions();
      setSessions(data);
    } catch {
      // 静默失败
    }
  }, []);

  // 选择会话，加载消息历史
  const handleSelectSession = async (id: string) => {
    try {
      const detail = await getAgentSession(id);
      setSessionId(detail.id);
      setMessages(
        detail.messages.map((m) => ({
          role: m.role,
          content: m.content,
        })),
      );
      if (detail.compute_target_kind && detail.compute_target_id) {
        setComputeTarget({
          kind: detail.compute_target_kind as "local" | "cloud",
          id: detail.compute_target_id,
          label: detail.compute_target_kind,
          status: "online",
        });
      }
    } catch {
      // 加载失败
    }
  };

  // 新建对话
  const handleNewChat = () => {
    setSessionId(null);
    setMessages([]);
  };

  const loadProposals = useCallback(async () => {
    try {
      const data = await listAgentProposals("pending");
      setProposals(data);
    } catch {
      // 静默失败
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const data = await listAgentProposals("pending");
        if (!cancelled) setProposals(data);
      } catch {
        // 静默失败
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // 发送消息
  const handleSend = async () => {
    const text = input.trim();
    if (!text || loading) return;

    setInput("");
    setMessages((prev) => [...prev, { role: "user", content: text }]);
    setLoading(true);

    try {
      const resp = await agentChat({
        message: text,
        session_id: sessionId ?? undefined,
        compute_target_kind: computeTarget?.kind,
        compute_target_id: computeTarget?.id,
      });

      setSessionId(resp.session_id);
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: resp.reply,
          proposals: resp.proposals,
        },
      ]);

      // 刷新提案列表
      if (resp.proposals.length > 0) {
        await loadProposals();
      }
    } catch (err: unknown) {
      const errorMsg =
        err instanceof Error ? err.message : "请求失败，请重试";
      setMessages((prev) => [
        ...prev,
        { role: "system", content: `错误: ${errorMsg}` },
      ]);
    } finally {
      setLoading(false);
    }
  };

  // 审批提案
  const handleApprove = async (proposalId: string) => {
    try {
      await approveProposal(proposalId);
      setMessages((prev) => [
        ...prev,
        {
          role: "system",
          content: `提案 ${proposalId.slice(0, 8)} 已批准并执行。`,
        },
      ]);
      await loadProposals();
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : "审批失败";
      setMessages((prev) => [
        ...prev,
        { role: "system", content: `审批失败: ${errorMsg}` },
      ]);
    }
  };

  // 拒绝提案
  const handleReject = async (proposalId: string) => {
    try {
      await rejectProposal(proposalId, "用户拒绝");
      setMessages((prev) => [
        ...prev,
        {
          role: "system",
          content: `提案 ${proposalId.slice(0, 8)} 已拒绝。`,
        },
      ]);
      await loadProposals();
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : "拒绝失败";
      setMessages((prev) => [
        ...prev,
        { role: "system", content: `操作失败: ${errorMsg}` },
      ]);
    }
  };

  // 快捷命令
  const quickCommands = [
    { label: "平台总览", message: "帮我看看平台上所有的资源概况" },
    { label: "数据集列表", message: "列出我所有的数据集" },
    { label: "训练任务", message: "查看我的训练任务状态" },
    { label: "模型文件", message: "列出我上传的模型文件" },
    { label: "算力状态", message: "查看可用的算力目标" },
  ];

  return (
    <div className="flex h-[calc(100vh-7rem)] gap-4">
      {/* 左侧：对话区 */}
      <div className="flex min-w-0 flex-1 flex-col rounded-lg border border-white/10 bg-zinc-900/50">
        {/* 顶栏 */}
        <div className="flex shrink-0 items-center justify-between border-b border-white/5 px-4 py-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="rounded px-2 py-1 text-xs text-zinc-400 hover:bg-white/5 hover:text-zinc-200 transition-colors"
              onClick={handleNewChat}
            >
              <i className="far fa-plus mr-1" aria-hidden />
              新对话
            </button>
            <button
              type="button"
              className="rounded px-2 py-1 text-xs text-zinc-400 hover:bg-white/5 hover:text-zinc-200 transition-colors"
              onClick={() => { void loadSessions(); setShowSessions((v) => !v); }}
            >
              <i className="far fa-clock-rotate-left mr-1" aria-hidden />
              历史
              {sessions.length > 0 && (
                <span className="ml-1 rounded-full bg-zinc-700 px-1.5 py-0.5 text-[10px] text-zinc-300">
                  {sessions.length}
                </span>
              )}
            </button>
          </div>
          {sessionId && (
            <span className="text-[10px] text-zinc-500 font-mono">
              {sessionId.slice(0, 8)}
            </span>
          )}
        </div>

        {/* 会话列表下拉 */}
        {showSessions && (
          <div className="border-b border-white/5 max-h-48 overflow-y-auto">
            {sessions.length === 0 ? (
              <div className="px-4 py-4 text-xs text-zinc-500 text-center">暂无历史对话</div>
            ) : (
              sessions.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className={`w-full px-4 py-2 text-left text-sm transition-colors hover:bg-white/5 ${
                    s.id === sessionId ? "bg-white/10 text-zinc-200" : "text-zinc-400"
                  }`}
                  onClick={() => { void handleSelectSession(s.id); setShowSessions(false); }}
                >
                  <span className="truncate block">{s.title || "新对话"}</span>
                  <span className="text-[10px] text-zinc-500">
                    {s.updated_at ? new Date(s.updated_at).toLocaleDateString("zh-CN") : "—"}
                  </span>
                </button>
              ))
            )}
          </div>
        )}

        {/* 消息列表 */}
        <div className="flex-1 overflow-y-auto p-4">
          {messages.length === 0 && (
            <div className="flex h-full flex-col items-center justify-center gap-6 text-zinc-400">
              <div className="text-center">
                <h2 className="text-lg font-medium text-zinc-200">
                  WAVE Agent
                </h2>
                <p className="mt-1 text-sm">
                  AI 助手可以帮你管理数据集、训练任务、模型文件等所有平台资源。
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2">
                {quickCommands.map((cmd) => (
                  <button
                    key={cmd.label}
                    type="button"
                    className="rounded-md bg-card/5 px-3 py-1.5 text-sm text-zinc-300 ring-1 ring-white/10 hover:bg-card/10"
                    onClick={() => {
                      setInput(cmd.message);
                    }}
                  >
                    {cmd.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg, i) => (
            <div
              key={i}
              className={`mb-4 flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[80%] rounded-lg px-4 py-2 text-sm ${
                  msg.role === "user"
                    ? "bg-blue-600 text-white dark:bg-blue-500"
                    : msg.role === "system"
                      ? "bg-yellow-900/30 text-yellow-200 ring-1 ring-yellow-500/20 dark:bg-yellow-900/40 dark:ring-yellow-500/30"
                      : "bg-zinc-800 text-zinc-100"
                }`}
              >
                <div className="whitespace-pre-wrap">{msg.content}</div>
                {msg.proposals && msg.proposals.length > 0 && (
                  <div className="mt-2 border-t border-white/10 pt-2">
                    <div className="text-xs text-zinc-400">
                      待审批操作 ({msg.proposals.length})：
                    </div>
                    {msg.proposals.map((p) => (
                      <div
                        key={p.id}
                        className="mt-1 text-xs text-orange-300 dark:text-orange-200"
                      >
                        {p.summary}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}

          {loading && (
            <div className="mb-4 flex justify-start">
              <div className="rounded-lg bg-zinc-800 px-4 py-2 text-sm text-zinc-400">
                思考中...
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* 输入区 */}
        <div className="border-t border-white/10 p-4">
          {/* 算力目标选择 */}
          <div className="mb-2 flex items-center gap-2 text-xs text-zinc-400">
            <span>算力目标:</span>
            <select
              className="rounded bg-zinc-800 px-2 py-1 text-xs text-zinc-300 ring-1 ring-white/10"
              value={computeTarget ? `${computeTarget.kind}:${computeTarget.id}` : ""}
              onChange={(e) => {
                if (!e.target.value) {
                  setComputeTarget(null);
                } else {
                  const [kind, id = ""] = e.target.value.split(":");
                  setComputeTarget({
                    kind: kind as "local" | "cloud",
                    id,
                    label: "",
                    status: "online",
                  });
                }
              }}
            >
              <option value="">自动选择</option>
              <option value="local:default">本地客户端</option>
              <option value="cloud:default">云端 CodeArts</option>
            </select>
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              className="flex-1 rounded-lg bg-zinc-800 px-4 py-2.5 text-sm text-zinc-100 ring-1 ring-white/10 placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
              placeholder="输入消息... 例如：帮我看看数据集标注进度"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleSend().catch(console.error);
                }
              }}
              disabled={loading}
            />
            <button
              type="button"
              className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-50 dark:bg-blue-500 dark:hover:bg-blue-400"
              onClick={() => void handleSend()}
              disabled={loading || !input.trim()}
            >
              发送
            </button>
          </div>
        </div>
      </div>

      {/* 右侧：审批队列 */}
      <div
        className={`flex shrink-0 flex-col rounded-lg border border-white/10 bg-zinc-900/50 transition-all ${
          showProposals ? "w-80" : "w-10"
        }`}
      >
        <button
          type="button"
          className="flex items-center justify-between px-3 py-2 text-sm text-zinc-300 hover:bg-card/5"
          onClick={() => setShowProposals((v) => !v)}
        >
          {showProposals && (
            <>
              <span>审批队列</span>
              {proposals.length > 0 && (
                <span className="rounded-full bg-orange-500/20 px-2 py-0.5 text-xs text-orange-300 dark:bg-orange-500/30 dark:text-orange-200">
                  {proposals.length}
                </span>
              )}
            </>
          )}
          <span className="text-zinc-500">{showProposals ? "◀" : "▶"}</span>
        </button>

        {showProposals && (
          <div className="flex-1 overflow-y-auto p-3">
            {proposals.length === 0 ? (
              <div className="py-8 text-center text-xs text-zinc-500">
                暂无待审批操作
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {proposals.map((p) => (
                  <ProposalCard
                    key={p.id}
                    proposal={p}
                    onApprove={() => void handleApprove(p.id)}
                    onReject={() => void handleReject(p.id)}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 提案卡片组件
// ---------------------------------------------------------------------------

function ProposalCard({
  proposal,
  onApprove,
  onReject,
}: {
  proposal: AgentProposalItem;
  onApprove: () => void;
  onReject: () => void;
}) {
  const [expanded, setExpanded] = useState(false);

  const statusColors: Record<string, string> = {
    pending: "bg-orange-500/20 text-orange-300 dark:bg-orange-500/30 dark:text-orange-200",
    approved: "bg-green-500/20 text-green-300 dark:bg-green-500/30 dark:text-green-200",
    rejected: "bg-red-500/20 text-red-300 dark:bg-red-500/30 dark:text-red-200",
    executed: "bg-blue-500/20 text-blue-300 dark:bg-blue-500/30 dark:text-blue-200",
    failed: "bg-red-500/20 text-red-300 dark:bg-red-500/30 dark:text-red-200",
  };

  let parsedPayload: Record<string, unknown> | null = null;
  if (proposal.payload_json) {
    try {
      parsedPayload = JSON.parse(proposal.payload_json) as Record<string, unknown>;
    } catch {
      // ignore
    }
  }

  return (
    <div className="rounded-md bg-zinc-800/50 p-3 ring-1 ring-white/5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="text-xs font-medium text-zinc-200">
            {proposal.summary}
          </div>
          <div className="mt-1 flex items-center gap-2">
            <span
              className={`rounded px-1.5 py-0.5 text-[10px] ${statusColors[proposal.status] || "bg-zinc-700 text-zinc-300"}`}
            >
              {proposal.status}
            </span>
            <span className="text-[10px] text-zinc-500">
              {proposal.tool_name}
            </span>
          </div>
        </div>
        <button
          type="button"
          className="text-[10px] text-zinc-500 hover:text-zinc-300"
          onClick={() => setExpanded((v) => !v)}
        >
          {expanded ? "收起" : "详情"}
        </button>
      </div>

      {expanded && parsedPayload && (
        <div className="mt-2 max-h-40 overflow-auto rounded bg-zinc-900/50 p-2">
          {parsedPayload.action === "patch_code" &&
          typeof parsedPayload.unified_diff === "string" ? (
            <pre className="whitespace-pre-wrap text-[10px] text-zinc-300">
              {parsedPayload.unified_diff}
            </pre>
          ) : parsedPayload.action === "write_file" &&
            typeof parsedPayload.content === "string" ? (
            <pre className="max-h-32 overflow-auto whitespace-pre-wrap text-[10px] text-zinc-300">
              {parsedPayload.content.slice(0, 2000)}
              {parsedPayload.content.length > 2000 && "\n... (截断)"}
            </pre>
          ) : (
            <pre className="whitespace-pre-wrap text-[10px] text-zinc-300">
              {JSON.stringify(parsedPayload, null, 2)}
            </pre>
          )}
        </div>
      )}

      {proposal.status === "pending" && (
        <div className="mt-2 flex gap-2">
          <button
            type="button"
            className="flex-1 rounded bg-green-600/20 px-2 py-1 text-xs text-green-300 hover:bg-green-600/30 dark:bg-green-600/30 dark:text-green-200 dark:hover:bg-green-600/40"
            onClick={onApprove}
          >
            批准
          </button>
          <button
            type="button"
            className="flex-1 rounded bg-red-600/20 px-2 py-1 text-xs text-red-300 hover:bg-red-600/30 dark:bg-red-600/30 dark:text-red-200 dark:hover:bg-red-600/40"
            onClick={onReject}
          >
            拒绝
          </button>
        </div>
      )}
    </div>
  );
}
