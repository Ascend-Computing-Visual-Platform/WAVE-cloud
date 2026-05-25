import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ShellListMenuItem } from "@/components/shell/ShellListMenuItem";
import { ShellMenuDivider, ShellMenuPanel } from "@/components/shell/ShellMenuPanel";
import { cn } from "@/lib/utils";
import { notifyComingSoon } from "@/lib/uiFeedback";

const menuPanelClass = cn(
  "!min-w-[13rem] !max-w-[calc(100vw-2rem)]",
  "[&_[role=menuitem]]:max-w-none",
  "[&_span]:max-w-none [&_span]:overflow-visible [&_span]:whitespace-nowrap",
);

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
      <ShellMenuPanel anchor="bottom end" variant="compact" className={menuPanelClass}>
        <ShellListMenuItem
          icon="fa-star"
          label="收藏工作流"
          onClick={() => notifyComingSoon("收藏工作流")}
        />
        <ShellListMenuItem
          icon="fa-thumbtack"
          label="全员置顶"
          onClick={() => notifyComingSoon("全员置顶")}
        />
        <ShellListMenuItem
          icon="fa-folder"
          label="移动工作流"
          onClick={() => notifyComingSoon("移动工作流")}
        />
        <ShellMenuDivider />
        <ShellListMenuItem
          icon="fa-gear"
          label="配置工作流"
          onClick={() => {
            void navigate(href);
          }}
        />
        <ShellListMenuItem
          icon="fa-clone"
          label="复制工作流"
          onClick={() => notifyComingSoon("复制工作流")}
        />
        <ShellMenuDivider />
        <ShellListMenuItem
          icon="fa-trash"
          label="移至回收站"
          danger
          onClick={() => void onDelete()}
        />
      </ShellMenuPanel>
    </DropdownMenu>
  );
}
