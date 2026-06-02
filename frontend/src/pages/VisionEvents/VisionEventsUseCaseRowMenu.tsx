import { toast } from "sonner";
import { RowOverflowMenu } from "@/components/shell/RowOverflowMenu";
import type { VisionUseCase } from "./visionEventsStorage";

export function VisionEventsUseCaseRowMenu({
  useCase,
  archived,
  onArchive,
  onUnarchive,
  onDelete,
  onConfigure,
  onRename,
}: {
  useCase: VisionUseCase;
  archived?: boolean;
  onArchive: () => void;
  onUnarchive: () => void;
  onDelete: () => void;
  onConfigure: () => void;
  onRename?: () => void;
}) {
  return (
    <RowOverflowMenu
      ariaLabel={`${useCase.name} 菜单`}
      items={[
        {
          icon: "fa-pen",
          label: "重命名",
          onClick: () => {
            onRename?.();
            toast.info("重命名用例 - 功能开发中");
          },
        },
        { icon: "fa-gear", label: "配置接入", onClick: onConfigure },
        archived
          ? { icon: "fa-box-open", label: "取消归档", onClick: onUnarchive }
          : { icon: "fa-archive", label: "归档", onClick: onArchive },
        { icon: "fa-trash", label: "删除", danger: true, onClick: onDelete },
      ]}
    />
  );
}
