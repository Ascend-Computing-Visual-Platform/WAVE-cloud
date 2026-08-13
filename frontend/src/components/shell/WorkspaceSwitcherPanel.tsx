import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
  workspaceSwitcherItemClass,
  workspaceSwitcherMetaClass,
  workspaceSwitcherTitleClass,
} from "./shellNavLinkClass";
import { ScrollAreaFill } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { emptyStateClass } from "@/lib/m3Classes";
import { ShellMenuPanelHeader, ShellMenuScroll } from "./ShellMenuPanel";
import type { WorkspaceSummary } from "@/types/workspace";
import { workspaceMemberLabel } from "./workspaceMemberLabel";

export function WorkspaceSwitcherPanel({
  workspaces,
  activeSlug,
  active,
  onSelect,
  onCreateClick,
  listClassName,
}: {
  workspaces: WorkspaceSummary[];
  activeSlug: string | null;
  active: WorkspaceSummary | undefined;
  onSelect: (slug: string) => void;
  onCreateClick: () => void;
  /** 移动端内联列表可滚动高度 */
  listClassName?: string;
}) {
  const { t } = useTranslation("common");
  const listBody =
    workspaces.length === 0 ? (
      <div className={cn(emptyStateClass, "gap-1 px-4 py-4")}>
        <p className="text-sm text-muted-foreground">暂无工作区</p>
      </div>
    ) : (
      workspaces.map((w) => {
        const selected = w.slug === (activeSlug ?? active?.slug);
        return (
          <button
            key={w.id}
            type="button"
            role="menuitem"
            aria-current={selected ? "true" : undefined}
            className={workspaceSwitcherItemClass(selected)}
            onClick={() => onSelect(w.slug)}
          >
            <span className={workspaceSwitcherTitleClass(selected)}>{w.name}</span>
            <span className={workspaceSwitcherMetaClass}>
              <span className="inline-flex items-center gap-1">
                <i className="far fa-globe text-[0.7rem] opacity-80" aria-hidden />
                {w.plan}
              </span>
              <span className="inline-flex items-center gap-1">
                <i className="far fa-users text-[0.7rem] opacity-80" aria-hidden />
                {workspaceMemberLabel(w.member_count)}
              </span>
            </span>
            {selected ? (
              <i
                className="far fa-check absolute top-1/2 right-2 -translate-y-1/2 text-sm text-primary"
                aria-hidden
              />
            ) : null}
          </button>
        );
      })
    );

  const listScrollClass = cn("menu-container__body flex min-w-0 flex-col gap-[2px]", listClassName);

  return (
    <>
      <ShellMenuPanelHeader
        title={t("tips.yourWorkspaces")}
        action={
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="shrink-0 rounded-full text-muted-foreground"
            aria-label="新建工作区"
            onClick={onCreateClick}
          >
            <i className="far fa-plus text-xs" aria-hidden />
          </Button>
        }
      />

      {listClassName ? (
        <ScrollAreaFill className={listScrollClass}>{listBody}</ScrollAreaFill>
      ) : (
        <ShellMenuScroll>{listBody}</ShellMenuScroll>
      )}
    </>
  );
}
