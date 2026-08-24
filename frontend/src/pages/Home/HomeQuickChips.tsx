import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { EXAMPLE_SOLUTIONS } from "./exampleSolutions";

export function HomeQuickChips({
  onSuggestionSelect,
  disabled,
}: {
  onSuggestionSelect?: (prompt: string) => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation("nav");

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
          {t("home.tryPublicModels")}
        </Link>
      </Button>
      <Button variant="outline" size="xs" className="px-3" asChild>
        <Link to="/projects">
          <i className="fas fa-wand-magic-sparkles scale-90" />
          {t("home.useOwnData")}
        </Link>
      </Button>
    </div>
  );
}
