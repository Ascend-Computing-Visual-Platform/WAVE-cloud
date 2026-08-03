import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { IS_WAVE_CLIENT } from "@/brand";
import { isCopilotAvailable } from "@/api/copilotHealth";
import { useCopilotSend } from "@/hooks/useCopilotSend";
import { getSessionUsername } from "@/lib/sessionUser";
import { HomeHero } from "./HomeHero";
import { HomeBottomPanel } from "./HomeBottomPanel";

export function HomePage() {
  const navigate = useNavigate();
  const username = getSessionUsername();
  const [input, setInput] = useState("");
  const [copilotOk, setCopilotOk] = useState<boolean | null>(
    IS_WAVE_CLIENT ? false : null,
  );
  const { busy, error, startConversation } = useCopilotSend();

  useEffect(() => {
    if (IS_WAVE_CLIENT) return;
    let cancelled = false;
    // 延迟到浏览器空闲期再探测，避免与首屏关键请求抢占带宽
    const run = () => {
      void isCopilotAvailable()
        .then((ok) => { if (!cancelled) setCopilotOk(ok); })
        .catch(() => {});
    };
    let id: number;
    if (typeof window.requestIdleCallback === "function") {
      id = window.requestIdleCallback(run, { timeout: 3000 });
    } else {
      id = window.setTimeout(run, 1000);
    }
    return () => {
      cancelled = true;
      if (typeof window.requestIdleCallback === "function") {
        window.cancelIdleCallback(id);
      } else {
        window.clearTimeout(id);
      }
    };
  }, []);

  async function handleSend(text?: string) {
    const trimmed = (text ?? input).trim();
    if (!trimmed) return;
    if (copilotOk === false) { toast.error("WAVE Agent 未启用，请检查服务端配置"); return; }
    const sessionId = await startConversation(trimmed);
    if (sessionId) { void navigate(`/agent?session=${encodeURIComponent(sessionId)}`); }
    else if (error) { toast.error(error); }
  }

  const copilotDisabled = copilotOk === false;
  const copilotError = copilotOk === false
    ? IS_WAVE_CLIENT
      ? "WAVE Client 离线隐私模式已禁用在线 Agent，请从项目页使用本机训练、测试和部署功能。"
      : "WAVE Agent 未启用。请设置 VELA_ENABLED=true；系统 LLM 未配置时仍可使用受控降级能力。"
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
