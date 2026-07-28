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
            <i className="fas fa-wand-magic scale-90" aria-hidden />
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
