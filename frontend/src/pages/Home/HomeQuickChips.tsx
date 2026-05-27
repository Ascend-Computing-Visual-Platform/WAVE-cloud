import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";

export function HomeQuickChips() {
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
