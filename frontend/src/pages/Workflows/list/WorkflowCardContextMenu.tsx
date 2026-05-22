import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ShellMenuDivider, ShellMenuPanel } from "@/components/shell/ShellMenuPanel";
import { cn } from "@/lib/utils";
import { notifyComingSoon } from "@/lib/uiFeedback";

function WorkflowMenuRow({
  icon,
  label,
  danger,
  onSelect,
}: {
  icon: string;
  label: string;
  danger?: boolean;
  onSelect?: () => void;
}) {
  return (
    <DropdownMenuItem
      className="p-0 focus:bg-transparent"
      onSelect={(e) => {
        e.preventDefault();
        onSelect?.();
      }}
    >
      <span className={cn("menu-item inactive w-full", danger && "danger")}>
        <span className="menu-item-label flex min-w-0 flex-1 flex-row items-center gap-2">
          <i
            className={cn("far fa-fw menu-item-icon shrink-0", icon, danger && "text-destructive")}
            aria-hidden
          />
          <span className="min-w-0 flex-1 pt-0.5">{label}</span>
        </span>
      </span>
    </DropdownMenuItem>
  );
}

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
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="relative z-30 shrink-0 text-muted-foreground shadow-none hover:bg-[var(--state-hover)]"
          aria-label={`${workflowName} 菜单`}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
        >
          <i className="far fa-ellipsis-vertical fa-fw text-sm" aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <ShellMenuPanel anchor="bottom end">
        <WorkflowMenuRow
          icon="fa-star"
          label="收藏工作流"
          onSelect={() => notifyComingSoon("收藏工作流")}
        />
        <WorkflowMenuRow
          icon="fa-thumbtack"
          label="全员置顶"
          onSelect={() => notifyComingSoon("全员置顶")}
        />
        <WorkflowMenuRow
          icon="fa-folder"
          label="移动工作流"
          onSelect={() => notifyComingSoon("移动工作流")}
        />
        <ShellMenuDivider />
        <WorkflowMenuRow
          icon="fa-gear"
          label="配置工作流"
          onSelect={() => navigate(href)}
        />
        <WorkflowMenuRow
          icon="fa-clone"
          label="复制工作流"
          onSelect={() => notifyComingSoon("复制工作流")}
        />
        <ShellMenuDivider />
        <WorkflowMenuRow
          icon="fa-trash"
          label="移至回收站"
          danger
          onSelect={() => void onDelete()}
        />
      </ShellMenuPanel>
    </DropdownMenu>
  );
}
