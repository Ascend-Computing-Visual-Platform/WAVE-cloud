import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { RowOverflowMenu } from "@/components/shell/RowOverflowMenu";
import { cn } from "@/lib/utils";

const menuPanelClass = cn("!min-w-[13rem]");

export function WorkflowCardContextMenu({
  href,
  workflowName,
  onDelete,
  onStar,
  onPin,
  onDuplicate,
  onValidate,
}: {
  href: string;
  workflowName: string;
  onDelete: () => void | Promise<void>;
  onStar?: () => void;
  onPin?: () => void;
  onDuplicate?: () => void;
  onValidate?: () => void | Promise<void>;
}) {
  const navigate = useNavigate();

  return (
    <RowOverflowMenu
      ariaLabel={`${workflowName} 菜单`}
      panelClassName={menuPanelClass}
      items={[
        {
          icon: "fa-star",
          label: "收藏工作流",
          onClick: () => {
            onStar?.();
            toast.success(`已收藏 "${workflowName}"`);
          },
        },
        {
          icon: "fa-thumbtack",
          label: "全员置顶",
          onClick: () => {
            onPin?.();
            toast.success(`已置顶 "${workflowName}"`);
          },
        },
        {
          icon: "fa-folder",
          label: "移动工作流",
          onClick: () => toast.info("移动工作流 - 功能开发中"),
        },
        {
          icon: "fa-circle-check",
          label: "校验工作流",
          onClick: () => {
            void onValidate?.();
          },
        },
        { type: "divider" },
        {
          icon: "fa-gear",
          label: "配置工作流",
          onClick: () => {
            void navigate(href);
          },
        },
        {
          icon: "fa-clone",
          label: "复制工作流",
          onClick: () => {
            onDuplicate?.();
            toast.success(`正在复制 "${workflowName}"...`);
          },
        },
        { type: "divider" },
        { icon: "fa-trash", label: "移至回收站", danger: true, onClick: () => void onDelete() },
      ]}
    />
  );
}
