import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { getSessionUsername } from "@/lib/sessionUser";
import { disconnectSocket } from "@/socket/socketClient";
import { ShellMenuItemLabel } from "./ShellMenuItemLabel";
import {
  ShellMenuAction,
  ShellMenuDivider,
  ShellMenuPanel,
  ShellMenuSectionTitle,
} from "./ShellMenuPanel";
import { shellMenuRowClass } from "./shellNavLinkClass";
import { ShellUserAvatar } from "./ShellUserAvatar";
import { ThemeToggle } from "./ThemeToggle";
import { cn } from "@/lib/utils";

const RESOURCE_LINKS = [
  { href: "https://github.com", label: "文档", icon: "fa-book" },
  { href: "https://github.com", label: "社区论坛", icon: "fa-comments" },
  { href: "https://github.com", label: "更新日志", icon: "fa-clipboard-list" },
] as const;

function LockedHelpRow({ icon, label }: { icon: string; label: string }) {
  return (
    <div className="flex w-full items-center" role="menuitem" aria-disabled="true">
      <span className={cn(shellMenuRowClass({ disabled: true }), "min-w-0 flex-1")}>
        <ShellMenuItemLabel icon={icon}>{label}</ShellMenuItemLabel>
      </span>
      <span
        className="mr-3 flex size-5 shrink-0 items-center justify-center rounded-[var(--radius-xs)] bg-[var(--color-credits-bg)] text-[var(--color-credits-border)]"
        aria-hidden
      >
        <i className="fas fa-lock text-[0.625rem]" />
      </span>
    </div>
  );
}

export function AccountMenu() {
  const navigate = useNavigate();
  const username = getSessionUsername();
  const avatarUrl = localStorage.getItem("avatar_url");
  const email = localStorage.getItem("user_email");

  function signOut() {
    localStorage.removeItem("access_token");
    localStorage.removeItem("username");
    localStorage.removeItem("avatar_url");
    localStorage.removeItem("user_email");
    disconnectSocket();
    navigate("/login", { replace: true });
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          className="mx-2 hidden h-auto w-[calc(100%-1rem)] min-w-0 justify-between gap-2 rounded-full px-3 py-2 md:flex data-[state=open]:bg-[var(--state-hover)]"
        >
          <ShellUserAvatar username={username} avatarUrl={avatarUrl} size="small" />
          <i
            className="far fa-chevron-right shrink-0 pr-0.5 text-xs text-muted-foreground"
            aria-hidden
          />
        </Button>
      </DropdownMenuTrigger>
      <ShellMenuPanel anchor="right end">
        <div className="flex w-full cursor-default items-center gap-2 px-3 py-3" role="none">
          <ShellUserAvatar
            username={username}
            avatarUrl={avatarUrl}
            email={email}
            size="medium"
          />
        </div>
        <ShellMenuDivider />
        <div className="px-3 py-2" role="none">
          <ThemeToggle />
        </div>
        <ShellMenuDivider />
        <ShellMenuAction asChild>
          <Link to="/workspace-settings/account" className={shellMenuRowClass()}>
            <ShellMenuItemLabel icon="fa-gear">账户设置</ShellMenuItemLabel>
          </Link>
        </ShellMenuAction>
        <ShellMenuAction asChild onSelect={signOut}>
          <button type="button" className={shellMenuRowClass()}>
            <ShellMenuItemLabel icon="fa-right-from-bracket">退出登录</ShellMenuItemLabel>
          </button>
        </ShellMenuAction>
        <ShellMenuDivider />
        <ShellMenuSectionTitle>资源</ShellMenuSectionTitle>
        {RESOURCE_LINKS.map((link) => (
          <ShellMenuAction key={link.label} asChild>
            <a
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
              className={shellMenuRowClass()}
            >
              <ShellMenuItemLabel icon={link.icon}>{link.label}</ShellMenuItemLabel>
            </a>
          </ShellMenuAction>
        ))}
        <ShellMenuDivider />
        <ShellMenuSectionTitle>获取帮助</ShellMenuSectionTitle>
        <ShellMenuAction asChild>
          <a href="mailto:support@wave.local" className={shellMenuRowClass()}>
            <ShellMenuItemLabel icon="fa-pen">发送反馈</ShellMenuItemLabel>
          </a>
        </ShellMenuAction>
        <ShellMenuAction asChild>
          <a
            href="https://github.com"
            target="_blank"
            rel="noopener noreferrer"
            className={shellMenuRowClass()}
          >
            <ShellMenuItemLabel icon="fa-bug">报告问题</ShellMenuItemLabel>
          </a>
        </ShellMenuAction>
        <LockedHelpRow icon="fa-envelope" label="邮件支持" />
        <LockedHelpRow icon="fa-comment-dots" label="在线聊天" />
        <LockedHelpRow icon="fa-video" label="专家咨询" />
      </ShellMenuPanel>
    </DropdownMenu>
  );
}
