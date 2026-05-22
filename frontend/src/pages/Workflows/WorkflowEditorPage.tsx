import { useEffect, useState } from "react";

import { Link, useNavigate } from "react-router-dom";

import { useParams, useSearchParams } from "react-router-dom";

import { toast } from "sonner";
import { notifyComingSoon, openProductFeedback } from "@/lib/uiFeedback";

import { PRODUCT_NAME } from "@/brand";

import { listWorkflows } from "@/api/workflows";

import { loadWorkflow } from "@/api/workflowChat";

import { Skeleton } from "@/components/ui/Skeleton";

import { useChatStore } from "@/stores/chatStore";

import { useWorkflowStore } from "@/stores/workflowStore";

import { ChatPanel } from "./ChatPanel";

import { WorkflowMainColumn } from "./WorkflowMainColumn";

export function WorkflowEditorPage() {
  const { urlSlug } = useParams();
  const navigate = useNavigate();

  const [search] = useSearchParams();

  const workflowUrl = urlSlug ?? search.get("workflowUrl") ?? "custom-workflow";

  const setWorkflow = useWorkflowStore((s) => s.setWorkflow);
  const sidebarOpen = useWorkflowStore((s) => s.sidebarOpen);
  const setSidebarOpen = useWorkflowStore((s) => s.setSidebarOpen);
  const clearMessages = useChatStore((s) => s.clearMessages);

  const [loading, setLoading] = useState(true);

  const [workflowName, setWorkflowName] = useState("Custom Workflow");

  const [mobileTab, setMobileTab] = useState<"chat" | "assets">("assets");

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      setLoading(true);

      try {
        const [wf, list] = await Promise.all([
          loadWorkflow(workflowUrl),
          listWorkflows().catch(() => []),
        ]);

        if (!cancelled) {
          setWorkflow(wf);
          const row = list.find((w) => w.url_slug === workflowUrl);
          setWorkflowName(row?.name ?? "Custom Workflow");
        }
      } catch {
        if (!cancelled) {
          setWorkflow({
            version: "1.0",
            inputs: [{ type: "WorkflowImage", name: "image" }],
            steps: [],
            outputs: [],
          });
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [workflowUrl, setWorkflow]);

  const handleNewChat = () => {
    clearMessages();
    setSidebarOpen(true);
    setMobileTab("chat");
    toast.success("已开始新对话");
  };

  const handleConversationHistory = () => {
    notifyComingSoon("对话历史");
  };

  const handleFeedback = () => {
    openProductFeedback();
  };

  if (loading) {
    return (
      <div className="flex h-[100dvh] w-full items-center justify-center bg-white">
        <Skeleton className="h-12 w-48" />
      </div>
    );
  }

  return (
    <div className="h-[100dvh] w-full overflow-hidden bg-white md:h-full">
      <div className="flex h-full w-full flex-col md:flex-row">
        {/* Mobile top sticky bar */}
        <div className="sticky top-0 z-20 hidden flex-shrink-0 items-center justify-between border-b border-gray-200 bg-white px-3 py-2">
          <div className="flex items-center gap-3">
            <button
              type="button"
              className="btn2 small ghost square relative"
              aria-label="Back to solutions"
              onClick={() => navigate("/workflows")}
            >
              <i className="far fa-arrow-left" />
            </button>
            <button
              type="button"
              className="btn2 xsmall primary relative"
              aria-label="New conversation"
              onClick={handleNewChat}
            >
              <i className="fas fa-plus" />
              New Chat
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="btn2 small ghost square relative"
              aria-label="Conversation history"
              onClick={handleConversationHistory}
            >
              <i className="far fa-clock-rotate-left" />
            </button>
          </div>
        </div>

        {/* Desktop left 60px toolbar */}
        <div className="hidden w-[60px] shrink-0 flex-col items-center border-r border-gray-200 py-4 md:flex">
          <Link
            to="/home"
            className="mb-4 flex-shrink-0"
            aria-label={`${PRODUCT_NAME} Home`}
          >
            <img
              src="/images/logomark-purple.svg"
              alt={PRODUCT_NAME}
              className="h-6 w-6"
              onError={(e) => {
                const t = e.currentTarget;
                t.style.display = "none";
                const fallback = document.createElement("span");
                fallback.className = "text-sm font-bold text-brand";
                fallback.textContent = PRODUCT_NAME.charAt(0);
                t.parentElement?.appendChild(fallback);
              }}
            />
          </Link>
          <div className="flex flex-col items-center gap-4">
            <button
              type="button"
              className="btn2 xsmall primary circle relative"
              aria-label="New conversation"
              onClick={handleNewChat}
            >
              <i className="fas fa-plus" />
            </button>
            <button
              type="button"
              className="btn2 small ghost square relative"
              aria-label="Conversation history"
              onClick={handleConversationHistory}
            >
              <i className="far fa-clock-rotate-left" />
            </button>
          </div>
          <div className="flex flex-1 flex-col items-center justify-end gap-1">
            <Link
              to="/workflows"
              className="btn2 small ghost square relative"
              aria-label="Back to solutions"
            >
              <i className="far fa-arrow-left" />
            </Link>
          </div>
        </div>

        {/* Chat sidebar (collapsible) */}
        <div
          className={`relative min-h-0 shrink-0 flex-col border-gray-200 bg-white md:transition-[flex-grow,flex-basis,width,opacity] md:duration-300 md:ease-in-out ${
            sidebarOpen
              ? "hidden w-[min(420px,32vw)] border-r opacity-100 md:flex"
              : "hidden overflow-hidden border-r-0 opacity-0 md:flex"
          }`}
          style={{
            flexGrow: sidebarOpen ? undefined : 0,
            flexBasis: sidebarOpen ? undefined : 0,
          }}
        >
          <ChatPanel
            workflowTitle={workflowName}
            onToggleChat={() => setSidebarOpen(false)}
          />
        </div>

        {/* Main column: preview / editor */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          <div className="hidden min-h-0 flex-1 md:flex">
            <WorkflowMainColumn
              workflowUrl={workflowUrl}
              workflowTitle={workflowName}
              chatOpen={sidebarOpen}
              onToggleChat={() => setSidebarOpen(!sidebarOpen)}
            />
          </div>
          <div className="min-h-0 flex-1 md:hidden">
            {mobileTab === "chat" ? (
              <ChatPanel workflowTitle={workflowName} />
            ) : (
              <WorkflowMainColumn
                workflowUrl={workflowUrl}
                workflowTitle={workflowName}
                chatOpen={sidebarOpen}
                onToggleChat={() => setSidebarOpen(true)}
              />
            )}
          </div>
        </div>

        {/* Mobile bottom bar */}
        <div className="relative flex shrink-0 items-center gap-2 border-t border-gray-200 bg-white px-2 py-3 md:hidden">
          <Link
            to="/home"
            aria-label="Home"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-gray-100"
          >
            <img
              src="/images/logomark-purple.svg"
              alt={PRODUCT_NAME}
              className="h-6 w-6"
              onError={(e) => {
                const t = e.currentTarget;
                t.style.display = "none";
                const fallback = document.createElement("span");
                fallback.className = "text-sm font-bold text-brand";
                fallback.textContent = PRODUCT_NAME.charAt(0);
                t.parentElement?.appendChild(fallback);
              }}
            />
          </Link>
          <button
            type="button"
            aria-label="New chat"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-700"
            onClick={handleNewChat}
          >
            <i className="far fa-plus text-base" />
          </button>
          <div className="flex min-w-0 flex-1 items-center rounded-xl bg-purple-100 p-1">
            <button
              type="button"
              className={`flex h-10 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-colors ${
                mobileTab === "chat"
                  ? "bg-white text-purple-700 shadow-sm"
                  : "text-purple-400 hover:text-purple-600"
              }`}
              onClick={() => setMobileTab("chat")}
            >
              <i className="far fa-message shrink-0 text-xs" />
              Chat
            </button>
            <button
              type="button"
              className={`flex h-10 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-colors ${
                mobileTab === "assets"
                  ? "bg-white text-purple-700 shadow-sm"
                  : "text-purple-400 hover:text-purple-600"
              }`}
              onClick={() => setMobileTab("assets")}
            >
              <i className="far fa-table-cells shrink-0 text-xs" />
              Assets
            </button>
          </div>
          <div className="flex shrink-0 items-center gap-0.5">
            <button
              aria-label="Chat history"
              className="flex h-11 w-11 items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-700"
              onClick={handleConversationHistory}
            >
              <i className="far fa-clock-rotate-left text-base" />
            </button>
            <button
              type="button"
              className="btn2 small ghost relative"
              aria-label="Feedback"
              onClick={handleFeedback}
            >
              <i className="far fa-face-smile" />
              <span className="hidden lg:inline">Feedback</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
