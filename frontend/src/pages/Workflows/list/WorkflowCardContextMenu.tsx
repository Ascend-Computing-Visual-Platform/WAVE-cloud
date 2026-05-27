import { useNavigate } from "react-router-dom";
import { RowOverflowMenu } from "@/components/shell/RowOverflowMenu";
import { cn } from "@/lib/utils";
import { notifyComingSoon } from "@/lib/uiFeedback";

const menuPanelClass = cn("!min-w-[13rem]");

export function WorkflowCardContextMenu({
  href,
  workflowName,
  onDelete,
}: {
  href: string;
  workflowName: string;
  onDelete: () => void | Promise<void>;
}) {
  const navigate = useNavigate();

  return (
    <RowOverflowMenu
      ariaLabel={`${workflowName} 菜单`}
      panelClassName={menuPanelClass}
      items={[
        { icon: "fa-star", label: "收藏工作流", onClick: () => notifyComingSoon("收藏工作流") },
        { icon: "fa-thumbtack", label: "全员置顶", onClick: () => notifyComingSoon("全员置顶") },
        { icon: "fa-folder", label: "移动工作流", onClick: () => notifyComingSoon("移动工作流") },
        { type: "divider" },
        {
          icon: "fa-gear",
          label: "配置工作流",
          onClick: () => {
            void navigate(href);
          },
        },
        { icon: "fa-clone", label: "复制工作流", onClick: () => notifyComingSoon("复制工作流") },
        { type: "divider" },
        { icon: "fa-trash", label: "移至回收站", danger: true, onClick: () => void onDelete() },
      ]}
    />
  );
}
