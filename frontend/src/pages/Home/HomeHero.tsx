import { Link } from "react-router-dom";
import { PRODUCT_NAME } from "@/brand";
import { HomeComposer } from "./HomeComposer";
import { HomeQuickChips } from "./HomeQuickChips";

export function HomeHero({
  username,
  input,
  onInputChange,
  onSend,
  busy,
  copilotDisabled,
  copilotError,
}: {
  username: string;
  input: string;
  onInputChange: (v: string) => void;
  onSend: (text?: string) => void;
  busy?: boolean;
  copilotDisabled?: boolean;
  copilotError?: string | null;
}) {
  return (
    <div className="relative mx-auto flex w-full max-w-3xl flex-col items-center gap-8 px-6 py-8">
      <span className="rounded-full border border-border bg-background/80 px-3 py-1 text-xs font-semibold uppercase tracking-widest text-primary shadow-none backdrop-blur">
        {PRODUCT_NAME} Agent
      </span>
      <div className="flex flex-col items-center text-center">
        <h1 className="text-3xl font-semibold text-foreground">
          {username}，今天要构建什么？
        </h1>
        <p className="text-sm text-muted-foreground">用 AI 构建并部署计算机视觉方案。</p>
        <Link
          to="/workspace-settings/api#mcp-connect"
          className="mt-4 inline-flex items-center gap-2 rounded-full border border-primary/25 bg-background/80 px-4 py-2 text-sm font-medium text-primary shadow-none backdrop-blur transition-colors hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <i className="fas fa-plug text-xs" aria-hidden />
          <span>配置 MCP</span>
          <span className="hidden text-xs font-normal text-muted-foreground sm:inline">
            连接 Codex、Claude Code 和 Cursor
          </span>
        </Link>
      </div>

      {copilotError && (
        <div className="w-full max-w-xl rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {copilotError}
        </div>
      )}

      <HomeComposer
        value={input}
        onChange={onInputChange}
        onSend={() => onSend()}
        busy={busy}
        disabled={copilotDisabled}
      />
      <HomeQuickChips
        onSuggestionSelect={(prompt) => onSend(prompt)}
        disabled={copilotDisabled || busy}
      />
    </div>
  );
}
