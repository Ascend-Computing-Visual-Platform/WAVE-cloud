import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { isCopilotAvailable } from "@/api/copilotHealth";
import { useCopilotSend } from "@/hooks/useCopilotSend";
import { getSessionUsername } from "@/lib/sessionUser";
import { HomeHero } from "./HomeHero";
import { HomeBottomPanel } from "./HomeBottomPanel";

export function HomePage() {
  const navigate = useNavigate();
  const username = getSessionUsername();
  const [input, setInput] = useState("");
  const [copilotOk, setCopilotOk] = useState<boolean | null>(null);
  const { busy, error, startConversation } = useCopilotSend();

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const ok = await isCopilotAvailable();
      if (!cancelled) setCopilotOk(ok);
    })();
    return () => { cancelled = true; };
  }, []);

  async function handleSend(text?: string) {
    const trimmed = (text ?? input).trim();
    if (!trimmed) return;
    if (copilotOk === false) { toast.error("Copilot 未启用，请检查服务端配置"); return; }
    const sessionId = await startConversation(trimmed);
    if (sessionId) { void navigate(`/copilot?session=${encodeURIComponent(sessionId)}`); }
    else if (error) { toast.error(error); }
  }

  const copilotDisabled = copilotOk === false;
  const copilotError = copilotOk === false
    ? "Copilot 未启用。请在 .env 中设置 COPILOT_ENABLED=true 并配置 OPENAI_API_KEY。"
    : null;

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-[var(--surface-container-lowest)]">
      <div className="home-page-gradient pointer-events-none absolute inset-0 z-0" aria-hidden />

      {/* Hero — takes available space, internal scroll if needed */}
      <div className="relative z-10 flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto px-4 py-12 sm:py-16">
        <div className="w-full max-w-4xl">
          <HomeHero
            username={username}
            input={input}
            onInputChange={setInput}
            onSend={(text) => void handleSend(text)}
            busy={busy}
            copilotDisabled={copilotDisabled}
            copilotError={copilotError}
          />
        </div>
      </div>

      {/* Bottom Panel — fixed at bottom, scrolls internally */}
      <div className="relative z-10 shrink-0">
        <div className="mx-auto max-w-5xl px-4">
          <HomeBottomPanel onExampleSelect={(prompt) => void handleSend(prompt)} />
        </div>
      </div>
    </div>
  );
}
