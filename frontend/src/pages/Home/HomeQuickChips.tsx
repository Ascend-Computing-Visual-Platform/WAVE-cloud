import { Link } from "react-router-dom";

export function HomeQuickChips() {
  return (
    <div className="flex flex-wrap justify-center gap-2">
      <Link to="/universe" className="btn2 xsmall tertiary !px-3">
        <i className="fas fa-wand-magic-sparkles scale-90" />
        试用公开模型
      </Link>
      <Link to="/datasets" className="btn2 xsmall tertiary !px-3">
        <i className="fas fa-wand-magic-sparkles scale-90" />
        使用自有数据
      </Link>
    </div>
  );
}
