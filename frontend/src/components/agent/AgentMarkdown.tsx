import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "@/lib/utils";

const markdownClass =
  "agent-markdown min-w-0 max-w-full overflow-hidden [overflow-wrap:anywhere] [&_*]:max-w-full [&_*]:[overflow-wrap:anywhere] [&_a]:break-words [&_code]:!whitespace-pre-wrap [&_code]:break-words [&_pre]:max-w-full [&_pre]:!whitespace-pre-wrap [&_pre]:overflow-x-hidden [&_p]:my-0 [&_p+p]:mt-2";

/** Agent 助手/推理区 Markdown（无气泡，与 Roboflow Solutions 一致） */
export function AgentMarkdown({
  children,
  tone = "body",
  className,
}: {
  children: string;
  tone?: "body" | "reasoning";
  className?: string;
}) {
  return (
    <div
      className={cn(
        markdownClass,
        tone === "reasoning"
          ? "text-sm leading-relaxed text-muted-foreground dark:text-muted-foreground"
          : "text-base text-foreground dark:text-foreground/90",
        className,
      )}
    >
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{children}</ReactMarkdown>
    </div>
  );
}
