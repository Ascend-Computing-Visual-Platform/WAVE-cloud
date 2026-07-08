/** 用户消息：右侧灰底气泡（仅用户侧使用） */
export function AgentUserBubble({ text }: { text: string }) {
  return (
    <div className="group/message flex w-full min-w-0 max-w-full justify-end overflow-x-hidden">
      <div className="flex min-w-0 max-w-[85%] flex-col items-end gap-1">
        <div className="max-w-full whitespace-pre-wrap rounded-lg border border-[var(--outline-variant)] bg-muted px-4 py-3 text-base text-foreground [overflow-wrap:anywhere] dark:border-border dark:bg-muted dark:text-foreground">
          {text}
        </div>
      </div>
    </div>
  );
}
