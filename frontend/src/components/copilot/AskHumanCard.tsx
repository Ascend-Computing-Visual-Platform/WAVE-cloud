import { Button } from "@/components/ui/button";
import { statusBadgeClass } from "@/lib/m3Classes";

export type HumanChoiceOption = {
  label: string;
  value?: string;
  description?: string;
  recommended?: boolean;
};

type Props = {
  question: string;
  options: Array<string | HumanChoiceOption>;
  busy?: boolean;
  onAnswer: (answer: string) => void;
};

/** Last-resort fallback when no question text is available at all. */
const EMPTY_QUESTION_FALLBACK = "请选择一个选项";

export function AskHumanCard({ question, options, busy, onAnswer }: Props) {
  const displayQuestion = question?.trim() || EMPTY_QUESTION_FALLBACK;
  const displayOptions: Array<string | HumanChoiceOption> = options?.length
    ? options
    : ["OK", "Cancel"];
  const hasDescriptions = displayOptions.some(
    (option) => typeof option !== "string" && Boolean(option.description),
  );

  return (
    <div className="rounded-[var(--radius-lg)] bg-[var(--surface-container)] p-4">
      <div className="flex items-center gap-2">
        <i
          className="fa-solid fa-circle-question shrink-0 text-base text-primary"
          aria-hidden
        />
        <span className="text-sm font-medium text-foreground">{displayQuestion}</span>
      </div>
      <div
        className={
          hasDescriptions
            ? "mt-3 grid gap-2 sm:grid-cols-2"
            : "mt-3 flex flex-wrap gap-2"
        }
      >
        {displayOptions.map((option) => {
          const normalized =
            typeof option === "string" ? { label: option } : option;
          return hasDescriptions ? (
            <button
              key={normalized.value ?? normalized.label}
              type="button"
              disabled={busy}
              className="group rounded-xl border border-border bg-background p-3 text-left transition-colors hover:border-primary/50 hover:bg-primary/5 disabled:cursor-not-allowed disabled:opacity-50"
              onClick={() => onAnswer(normalized.label)}
            >
              <span className="flex items-center justify-between gap-2 text-sm font-medium text-foreground">
                {normalized.label}
                {normalized.recommended ? (
                  <span className={statusBadgeClass("primary")}>
                    推荐
                  </span>
                ) : null}
              </span>
              {normalized.description ? (
                <span className="mt-1 block text-xs leading-5 text-muted-foreground">
                  {normalized.description}
                </span>
              ) : null}
            </button>
          ) : (
            <Button
              key={normalized.value ?? normalized.label}
              type="button"
              size="sm"
              disabled={busy}
              onClick={() => onAnswer(normalized.label)}
            >
              {normalized.label}
            </Button>
          );
        })}
      </div>
    </div>
  );
}
