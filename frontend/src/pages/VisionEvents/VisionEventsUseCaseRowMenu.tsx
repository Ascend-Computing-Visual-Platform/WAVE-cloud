import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ShellListMenuItem } from "@/components/shell/ShellListMenuItem";
import { ShellMenuPanel } from "@/components/shell/ShellMenuPanel";
import { notifyComingSoon } from "@/lib/uiFeedback";
import type { VisionUseCase } from "./visionEventsStorage";

export function VisionEventsUseCaseRowMenu({
  useCase,
  archived,
  onArchive,
  onUnarchive,
  onDelete,
  onConfigure,
}: {
  useCase: VisionUseCase;
  archived?: boolean;
  onArchive: () => void;
  onUnarchive: () => void;
  onDelete: () => void;
  onConfigure: () => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="text-muted-foreground shadow-none hover:border-border hover:bg-[var(--state-hover)]"
          aria-label={`${useCase.name} 菜单`}
          onClick={(e) => e.stopPropagation()}
        >
          <i className="fal fa-ellipsis-vertical fa-fw text-sm" aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <ShellMenuPanel anchor="bottom end" variant="compact" className="!min-w-[11rem]">
        <ShellListMenuItem icon="fa-pen" label="重命名" onClick={() => notifyComingSoon("重命名用例")} />
        <ShellListMenuItem icon="fa-gear" label="配置接入" onClick={onConfigure} />
        {archived ? (
          <ShellListMenuItem icon="fa-box-open" label="取消归档" onClick={onUnarchive} />
        ) : (
          <ShellListMenuItem icon="fa-archive" label="归档" onClick={onArchive} />
        )}
        <ShellListMenuItem icon="fa-trash" label="删除" danger onClick={onDelete} />
      </ShellMenuPanel>
    </DropdownMenu>
  );
}
