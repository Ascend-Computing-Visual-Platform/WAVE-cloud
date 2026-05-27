import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { openProductFeedback } from "@/lib/uiFeedback";
import { PRODUCT_NAME } from "@/brand";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/Skeleton";
import { cn } from "@/lib/utils";
import { useChatStore } from "@/stores/chatStore";
import { useWorkflowStore } from "@/stores/workflowStore";
import { AgentChatHistory } from "@/components/agent/AgentChatHistory";
import { WorkflowConfigureDialog } from "@/components/dialogs/WorkflowConfigureDialog";
import { ChatPanel } from "./editor/ChatPanel";
import { WorkflowMainColumn } from "./WorkflowMainColumn";
import { useWorkflowEditorLoad } from "./useWorkflowEditorLoad";

export function WorkflowEditorPage() {
  const { t } = useTranslation("workflows");
  const { t: tc } = useTranslation("common");
  const { urlSlug } = useParams();
  const navigate = useNavigate();

  const [search] = useSearchParams();

  const workflowUrl = urlSlug ?? search.get("workflowUrl") ?? "custom-workflow";

  const sidebarOpen = useWorkflowStore((s) => s.sidebarOpen);
  const setSidebarOpen = useWorkflowStore((s) => s.setSidebarOpen);
  const clearMessages = useChatStore((s) => s.clearMessages);

  const { loading, workflowName, setWorkflowName } = useWorkflowEditorLoad(workflowUrl);

  const [mobileTab, setMobileTab] = useState<"chat" | "assets">("assets");
  const [configureOpen, setConfigureOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);

  const handleNewChat = () => {
    clearMessages();
    setSidebarOpen(true);
    setMobileTab("chat");
    toast.success(t("newChatStarted"));
  };

  const handleConversationHistory = () => {
    setHistoryOpen(true);
  };

  const handleFeedback = () => {
    openProductFeedback();
  };

  if (loading) {
    return (
      <div className="flex h-[100dvh] w-full items-center justify-center bg-background">
        <Skeleton className="h-12 w-48" />
      </div>
    );
  }

  return (
    <div className="h-[100dvh] w-full overflow-hidden bg-background md:h-full">
      <div className="flex h-full w-full flex-col md:flex-row">
        {/* Mobile top sticky bar */}
        <div className="sticky top-0 z-20 hidden flex-shrink-0 items-center justify-between border-b border-border bg-background px-3 py-2">
          <div className="flex items-center gap-3">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="!rounded-[var(--radius-sm)]"
              aria-label={t("backToSolutions")}
              onClick={() => { void navigate("/workflows"); }}
            >
              <i className="far fa-arrow-left" />
            </Button>
            <Button type="button" size="xs" aria-label={t("newConversation")} onClick={handleNewChat}>
              <i className="fas fa-plus" />
              {t("newChat")}
            </Button>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="!rounded-[var(--radius-sm)]"
              aria-label={t("conversationHistory")}
              onClick={handleConversationHistory}
            >
              <i className="far fa-clock-rotate-left" />
            </Button>
          </div>
        </div>

        {/* Desktop left 60px toolbar */}
        <div className="hidden w-[60px] shrink-0 flex-col items-center border-r border-border py-4 md:flex">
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
                fallback.className = "text-sm font-bold text-primary";
                fallback.textContent = PRODUCT_NAME.charAt(0);
                t.parentElement?.appendChild(fallback);
              }}
            />
          </Link>
          <div className="flex flex-col items-center gap-4">
            <Button
              type="button"
              size="icon-xs"
              aria-label={t("newConversation")}
              onClick={handleNewChat}
            >
              <i className="fas fa-plus" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="!rounded-[var(--radius-sm)]"
              aria-label={t("conversationHistory")}
              onClick={handleConversationHistory}
            >
              <i className="far fa-clock-rotate-left" />
            </Button>
          </div>
          <div className="flex flex-1 flex-col items-center justify-end gap-1">
            <Button variant="ghost" size="icon-sm" className="!rounded-[var(--radius-sm)]" asChild>
              <Link to="/workflows" aria-label={t("backToSolutions")}>
                <i className="far fa-arrow-left" />
              </Link>
            </Button>
          </div>
        </div>

        {/* Chat sidebar (collapsible) */}
        <div
          className={cn(
            "relative flex min-h-0 flex-col border-gray-200 bg-white md:transition-[width,opacity] md:duration-300 md:ease-in-out dark:border-border dark:bg-background",
            sidebarOpen
              ? "hidden min-h-0 opacity-100 md:flex md:w-[420px] md:shrink-0 md:border-r"
              : "hidden overflow-hidden opacity-0 md:flex md:w-0 md:min-w-0",
          )}
        >
          <ChatPanel workflowTitle={workflowName} />
        </div>

        {/* Main column: preview / editor */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          <div className="hidden min-h-0 flex-1 md:flex">
            <WorkflowMainColumn
              workflowUrl={workflowUrl}
              workflowTitle={workflowName}
              chatOpen={sidebarOpen}
              onToggleChat={() => setSidebarOpen(!sidebarOpen)}
              onOpenConfigure={() => setConfigureOpen(true)}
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
                onOpenConfigure={() => setConfigureOpen(true)}
              />
            )}
          </div>
        </div>

        {/* Mobile bottom bar */}
        <div className="relative flex shrink-0 items-center gap-2 border-t border-border bg-background px-2 py-3 md:hidden">
          <Link
            to="/home"
            aria-label={t("home")}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-muted"
          >
            <img
              src="/images/logomark-purple.svg"
              alt={PRODUCT_NAME}
              className="h-6 w-6"
              onError={(e) => {
                const t = e.currentTarget;
                t.style.display = "none";
                const fallback = document.createElement("span");
                fallback.className = "text-sm font-bold text-primary";
                fallback.textContent = PRODUCT_NAME.charAt(0);
                t.parentElement?.appendChild(fallback);
              }}
            />
          </Link>
          <button
            type="button"
            aria-label={t("newChat")}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            onClick={handleNewChat}
          >
            <i className="far fa-plus text-base" />
          </button>
          <div className="flex min-w-0 flex-1 items-center rounded-[var(--radius-lg)] bg-muted p-1">
            <button
              type="button"
              className={cn(
                "flex h-10 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-[var(--radius-md)] px-3 text-sm font-medium transition-colors",
                mobileTab === "chat"
                  ? "workflow-segment-active"
                  : "text-muted-foreground hover:bg-[var(--state-hover)] hover:text-foreground",
              )}
              onClick={() => setMobileTab("chat")}
            >
              <i className="far fa-message shrink-0 text-xs" />
              {t("chat")}
            </button>
            <button
              type="button"
              className={cn(
                "flex h-10 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-[var(--radius-md)] px-3 text-sm font-medium transition-colors",
                mobileTab === "assets"
                  ? "workflow-segment-active"
                  : "text-muted-foreground hover:bg-[var(--state-hover)] hover:text-foreground",
              )}
              onClick={() => setMobileTab("assets")}
            >
              <i className="far fa-table-cells shrink-0 text-xs" />
              {t("assets")}
            </button>
          </div>
          <div className="flex shrink-0 items-center gap-0.5">
            <button
              aria-label={t("chatHistory")}
              className="flex h-11 w-11 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              onClick={handleConversationHistory}
            >
              <i className="far fa-clock-rotate-left text-base" />
            </button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label={tc("feedback")}
              onClick={handleFeedback}
            >
              <i className="far fa-face-smile" />
              <span className="hidden lg:inline">{tc("feedback")}</span>
            </Button>
          </div>
        </div>
      </div>

      <WorkflowConfigureDialog
        open={configureOpen}
        onOpenChange={setConfigureOpen}
        urlSlug={workflowUrl}
        workflowName={workflowName}
        workspaceUrlPrefix={`${window.location.origin}/workflows/`}
        onSaved={({ name }) => setWorkflowName(name)}
      />

      <AgentChatHistory
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        onSelect={(id) => { void navigate(`/copilot?session=${encodeURIComponent(id)}`); }}
      />
    </div>
  );
}
