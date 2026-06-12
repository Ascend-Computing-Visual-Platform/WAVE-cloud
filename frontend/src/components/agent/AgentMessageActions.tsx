import { toast } from "sonner";
import { useTranslation } from "react-i18next";

export function AgentMessageActions({ text }: { text: string }) {
  const { t: tc } = useTranslation("common");

  return (
    <div className="relative flex items-center gap-0.5 opacity-0 transition-opacity group-hover/message:opacity-100">
      <button
        type="button"
        className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        title={tc("copy")}
        onClick={() => {
          void navigator.clipboard.writeText(text).then(
            () => toast.success(tc("copied")),
            () => toast.error(tc("copyFailed")),
          );
        }}
      >
        <i className="far fa-copy text-sm" aria-hidden />
      </button>
      <button
        type="button"
        className="flex h-7 items-center gap-1.5 rounded-md px-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        title={tc("notHelpful")}
        onClick={() => toast.info(tc("thanksFeedback"))}
      >
        <i className="far fa-thumbs-down text-sm" aria-hidden />
        <span className="text-xs">{tc("notHelpful")}</span>
      </button>
    </div>
  );
}
