import type { CopilotVerification } from "@/types/api";

export function VerificationEvidenceCard({ verification }: { verification: CopilotVerification }) {
  return (
    <section data-testid="annotation-verification" className={`rounded-[var(--radius-lg)] border p-3 text-sm ${verification.verified ? "border-emerald-300 bg-emerald-50/50 dark:border-emerald-900 dark:bg-emerald-950/20" : "border-red-300 bg-red-50/50 dark:border-red-900 dark:bg-red-950/20"}`}>
      <h3 className="font-medium text-foreground">{verification.verified ? "验证通过" : "验证未通过"}</h3>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        {verification.expected && <pre className="overflow-auto rounded bg-background/70 p-2 text-xs text-muted-foreground">期望\n{JSON.stringify(verification.expected, null, 2)}</pre>}
        {verification.actual && <pre className="overflow-auto rounded bg-background/70 p-2 text-xs text-muted-foreground">实际\n{JSON.stringify(verification.actual, null, 2)}</pre>}
      </div>
      {verification.evidence && verification.evidence.length > 0 && (
        <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
          {verification.evidence.map((item, index) => <li key={index}>{JSON.stringify(item)}</li>)}
        </ul>
      )}
    </section>
  );
}
