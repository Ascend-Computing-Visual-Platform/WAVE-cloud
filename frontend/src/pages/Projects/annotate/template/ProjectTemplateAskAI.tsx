import { useCallback, useId, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { AgentChatComposer } from "@/components/agent/AgentChatComposer";
import { AgentSimpleChatMessages } from "@/components/agent/AgentChatMessages";
import { cn } from "@/lib/utils";

type TemplateChatMessage = {
  id: string;
  role: "user" | "assistant";
  text: string;
  reasoning?: string;
};

/**
 * 标注模板「AI 生成」：嵌入式 Roboflow Agent 对话布局（消息区 + 底部 Composer）。
 */
export function ProjectTemplateAskAI({
  className,
  onApplyTemplate,
}: {
  className?: string;
  onApplyTemplate?: (xml: string) => void;
}) {
  const { t } = useTranslation("projects");
  const baseId = useId();
  const [messages, setMessages] = useState<TemplateChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);

  const totalChars = useMemo(
    () => messages.reduce((n, m) => n + m.text.length, 0),
    [messages],
  );

  const onSend = useCallback(() => {
    const text = input.trim();
    if (!text || busy) return;
    setInput("");
    const userMsg: TemplateChatMessage = {
      id: `${baseId}-u-${Date.now()}`,
      role: "user",
      text,
    };
    setMessages((prev) => [...prev, userMsg]);
    setBusy(true);

    window.setTimeout(() => {
      setBusy(false);
      const reply =
        "Template generation will connect to the Agent API soon. For now, refine your prompt in Code view or paste XML manually.";
      setMessages((prev) => [
        ...prev,
        {
          id: `${baseId}-a-${Date.now()}`,
          role: "assistant",
          text: reply,
          reasoning:
            "The user asked for a labeling template. Without a backend, I can only acknowledge the request and suggest using the code editor.",
        },
      ]);
      onApplyTemplate?.(
        `<View>\n  <Image name="image" value="$image"/>\n  <!-- Generated from: ${text.slice(0, 80)} -->\n</View>`,
      );
    }, 900);
  }, [baseId, busy, input, onApplyTemplate]);

  return (
    <div
      className={cn(
        "relative -m-3 flex min-h-0 flex-1 flex-col overflow-hidden bg-white dark:bg-background",
        className,
      )}
    >
      <div className="relative flex min-h-0 flex-1 flex-col">
        <AgentSimpleChatMessages messages={messages} busy={busy} />
        <AgentChatComposer
          value={input}
          onChange={setInput}
          onSend={onSend}
          busy={busy}
          placeholder={t("templateAskPlaceholder")}
          messageCount={messages.length}
          totalChars={totalChars}
        />
      </div>
    </div>
  );
}
