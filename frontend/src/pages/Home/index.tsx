import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { isCopilotAvailable } from "@/api/copilotHealth";
import { useCopilotSend } from "@/hooks/useCopilotSend";
import { getSessionUsername } from "@/lib/sessionUser";
import { HomeHero } from "./HomeHero";
import { HomeBottomPanel } from "./HomeBottomPanel";

const HOME_GRADIENT =
  "radial-gradient(circle at center top, rgba(192, 132, 252, 0.22), transparent 38%), " +
  "radial-gradient(circle at left bottom, rgba(59, 130, 246, 0.15), transparent 30%), " +
  "radial-gradient(circle at right center, rgb(237, 233, 254), transparent 30%), " +
  "radial-gradient(at 60% 70%, rgba(135, 206, 235, 0.08), transparent 50%), " +
  "linear-gradient(rgb(255, 255, 255) 0%, rgb(247, 247, 251) 100%)";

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
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleSend(text?: string) {
    const trimmed = (text ?? input).trim();
    if (!trimmed) return;
    if (copilotOk === false) {
      toast.error("Copilot 未启用，请检查服务端配置");
      return;
    }
    const sessionId = await startConversation(trimmed);
    if (sessionId) {
      navigate(`/copilot?session=${encodeURIComponent(sessionId)}`);
    } else if (error) {
      toast.error(error);
    }
  }

  const copilotDisabled = copilotOk === false;
  const copilotError =
    copilotOk === false
      ? "Copilot 未启用。请在 .env 中设置 COPILOT_ENABLED=true 并配置 OPENAI_API_KEY。"
      : null;

  return (
    <div className="relative z-0 flex min-h-full w-full flex-col items-center overflow-y-auto">
      <div
        className="pointer-events-none absolute inset-0 z-0"
        style={{ background: HOME_GRADIENT }}
        aria-hidden
      />
      <HomeHero
        username={username}
        input={input}
        onInputChange={setInput}
        onSend={() => void handleSend()}
        busy={busy}
        copilotDisabled={copilotDisabled}
        copilotError={copilotError}
      />
      <div className="relative w-full px-4 pb-12">
        <div className="mx-auto flex max-w-5xl justify-center">
          <HomeBottomPanel onExampleSelect={(prompt) => void handleSend(prompt)} />
        </div>
      </div>
    </div>
  );
}
