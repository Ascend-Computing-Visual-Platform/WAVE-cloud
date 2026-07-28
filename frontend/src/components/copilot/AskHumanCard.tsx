import { Button } from "@/components/ui/button";

type Props = {
  question: string;
  options: string[];
  busy?: boolean;
  onAnswer: (answer: string) => void;
};

/** Last-resort fallback when no question text is available at all. */
const EMPTY_QUESTION_FALLBACK = "请选择一个选项";

export function AskHumanCard({ question, options, busy, onAnswer }: Props) {
  const displayQuestion = question?.trim() || EMPTY_QUESTION_FALLBACK;
  const displayOptions = options?.length ? options : ["OK", "Cancel"];

  return (
    <div className="rounded-[var(--radius-lg)] bg-[var(--surface-container)] p-4">
      <div className="flex items-center gap-2">
        <i
          className="fa-solid fa-circle-question shrink-0 text-base text-primary"
          aria-hidden
        />
        <span className="text-sm font-medium text-foreground">{displayQuestion}</span>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {displayOptions.map((opt) => (
          <Button
            key={opt}
            type="button"
            size="sm"
            disabled={busy}
            onClick={() => onAnswer(opt)}
          >
            {opt}
          </Button>
        ))}
      </div>
    </div>
  );
}
