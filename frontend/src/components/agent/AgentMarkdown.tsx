import { type ReactElement, useState } from "react";
import { useTranslation } from "react-i18next";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkBreaks from "remark-breaks";
import { cn } from "@/lib/utils";

const markdownClass =
  "agent-markdown min-w-0 max-w-full overflow-hidden [overflow-wrap:anywhere] [&_*]:max-w-full [&_*]:[overflow-wrap:anywhere] [&_a]:break-words [&_code]:!whitespace-pre-wrap [&_code]:break-words [&_pre]:max-w-full [&_pre]:!whitespace-pre-wrap [&_pre]:overflow-x-hidden [&_p]:my-0 [&_p]:leading-[1.85] [&_p+p]:mt-3 [&_li]:leading-[1.8] [&_li+li]:mt-1.5 [&_ul]:my-3 [&_ol]:my-3 [&_h1]:mb-3 [&_h1]:mt-5 [&_h2]:mb-3 [&_h2]:mt-5 [&_h3]:mb-2 [&_h3]:mt-4";

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const { t } = useTranslation("common");

  function handleCopy() {
    void navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  }

  return (
    <button
      type="button"
      className="absolute top-2 right-2 rounded-md bg-[var(--surface-container-low)] px-2 py-1 text-xs text-muted-foreground opacity-0 transition-opacity hover:bg-[var(--surface-container)] group-hover/codeblock:opacity-100"
      onClick={handleCopy}
    >
      {copied ? (
        <span className="flex items-center gap-1">
          <i className="fas fa-check text-[10px] text-green-500" aria-hidden />
          {t("copied")}
        </span>
      ) : (
        <span className="flex items-center gap-1">
          <i className="far fa-copy text-[10px]" aria-hidden />
          {t("copy")}
        </span>
      )}
    </button>
  );
}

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
          ? "text-sm leading-relaxed text-muted-foreground"
          : "text-base leading-relaxed text-foreground/90",
        className,
      )}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkBreaks]}
        components={{
          pre({ children }) {
            const codeElement = children as ReactElement<{ children?: string; className?: string }>;
            const codeText = codeElement?.props?.children?.replace(/\n$/, "") ?? "";
            const className = codeElement?.props?.className ?? "";
            return (
              <pre className="group/codeblock relative">
                <CopyButton text={codeText} />
                <code className={className}>{codeElement?.props?.children}</code>
              </pre>
            );
          },
          code({ className, children, ...props }) {
            const isInline = !className?.startsWith("language-");
            if (isInline) {
              return (
                <code className={cn("rounded bg-[var(--surface-container-high)] px-1 py-0.5 text-[0.9em]", className)} {...props}>
                  {children}
                </code>
              );
            }
            return <code className={className} {...props}>{children}</code>;
          },
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
