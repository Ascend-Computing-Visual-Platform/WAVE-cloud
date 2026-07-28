import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { EXAMPLE_SOLUTIONS } from "./exampleSolutions";

export function HomeQuickChips({
  onSuggestionSelect,
  disabled,
}: {
  /** 选中后提交到 Agent（Copilot 会话） */
  onSuggestionSelect?: (prompt: string) => void;
  disabled?: boolean;
}) {
  if (onSuggestionSelect) {
    return (
      <div className="flex flex-wrap justify-center gap-2">
        {EXAMPLE_SOLUTIONS.map((ex) => (
          <Button
            key={ex.id}
            type="button"
            variant="outline"
            size="xs"
            className="px-3"
            disabled={disabled}
            onClick={() => onSuggestionSelect(ex.prompt)}
          >
            <svg class="inline-block scale-90"" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3l1.9 5.8a1 1 0 001.3.6l5.8-1.9-1.9 5.8a1 1 0 00.6 1.3l5.8 1.9-5.8 1.9a1 1 0 00-.6 1.3l1.9 5.8-5.8-1.9a1 1 0 00-1.3.6L12 21l-1.9-5.8a1 1 0 00-1.3-.6l-5.8 1.9 1.9-5.8a1 1 0 00-.6-1.3l-5.8-1.9 5.8-1.9a1 1 0 00.6-1.3L5.3 3l5.8 1.9a1 1 0 001.3-.6L12 3z"/></svg>
            {ex.title}
          </Button>
        ))}
      </div>
    );
  }

  return (
    <div className="flex flex-wrap justify-center gap-2">
      <Button variant="outline" size="xs" className="px-3" asChild>
        <Link to="/universe">
          <i className="fas fa-wand-magic-sparkles scale-90" />
          试用公开模型
        </Link>
      </Button>
      <Button variant="outline" size="xs" className="px-3" asChild>
        <Link to="/projects">
          <i className="fas fa-wand-magic-sparkles scale-90" />
          使用自有数据
        </Link>
      </Button>
    </div>
  );
}
