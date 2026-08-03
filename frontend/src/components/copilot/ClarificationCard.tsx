import { useState } from "react";
import type { CopilotPendingAction } from "@/types/api";
import { Button } from "@/components/ui/button";

export function ClarificationCard({ action, busy, onRespond }: { action: CopilotPendingAction; busy?: boolean; onRespond: (response: string) => void }) {
  const [response, setResponse] = useState("");
  return (
    <section data-testid="annotation-clarification" className="rounded-[var(--radius-lg)] border border-amber-300 bg-amber-50/50 p-3 text-sm dark:border-amber-900 dark:bg-amber-950/20">
      <h3 className="font-medium text-foreground">需要补充信息</h3>
      <p className="mt-1 text-foreground">{action.question ?? action.summary}</p>
      <label className="mt-3 block text-xs font-medium text-foreground" htmlFor={`clarification-${action.id}`}>回答</label>
      <input id={`clarification-${action.id}`} value={response} onChange={(event) => setResponse(event.target.value)} className="mt-1 w-full rounded-sm border border-input bg-background px-3 py-2 text-sm" disabled={busy} />
      <Button type="button" size="sm" className="mt-3" disabled={busy || !response.trim()} onClick={() => onRespond(response.trim())}>提交回答</Button>
    </section>
  );
}
