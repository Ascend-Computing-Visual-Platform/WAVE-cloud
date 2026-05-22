import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { getSessionUsername } from "@/lib/sessionUser";
import { disconnectSocket } from "@/socket/socketClient";
import { ShellMenuItemLabel } from "./ShellMenuItemLabel";
import {
  ShellMenuDivider,
  ShellMenuPanel,
  ShellMenuSectionTitle,
} from "./ShellMenuPanel";
import { ShellUserAvatar } from "./ShellUserAvatar";
import { ThemeToggle } from "./ThemeToggle";

const RESOURCE_LINKS = [
  { href: "https://github.com", label: "文档", icon: "fa-book" },
  { href: "https://github.com", label: "社区论坛", icon: "fa-comments" },
  { href: "https://github.com", label: "更新日志", icon: "fa-list-check" },
] as const;

function LockedHelpRow({ icon, label }: { icon: string; label: string }) {
  return (
    <div className="menu-item-row" role="menuitem" aria-disabled="true">
      <span className="menu-item inactive pointer-events-none opacity-50">
        <ShellMenuItemLabel icon={icon}>{label}</ShellMenuItemLabel>
      </span>
      <div className="mr-3 flex shrink-0 items-center justify-center">
        <div className="chip square yellow">
          <i className="fas fa-lock" aria-hidden />
        </div>
      </div>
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
        <div className="menu-item !cursor-default !py-3" role="none">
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
        <DropdownMenuItem className="p-0 focus:bg-transparent" asChild>
          <Link to="/workspace-settings/members" className="menu-item inactive">
            <ShellMenuItemLabel icon="fa-user">账户设置</ShellMenuItemLabel>
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem
          className="p-0 focus:bg-transparent"
          onSelect={signOut}
        >
          <span className="menu-item inactive">
            <ShellMenuItemLabel icon="fa-right-from-bracket">退出登录</ShellMenuItemLabel>
          </span>
        </DropdownMenuItem>
        <ShellMenuDivider />
        <ShellMenuSectionTitle>资源</ShellMenuSectionTitle>
        {RESOURCE_LINKS.map((link) => (
          <DropdownMenuItem key={link.label} className="p-0 focus:bg-transparent" asChild>
            <a
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
              className="menu-item inactive"
            >
              <ShellMenuItemLabel icon={link.icon}>{link.label}</ShellMenuItemLabel>
            </a>
          </DropdownMenuItem>
        ))}
        <ShellMenuDivider />
        <ShellMenuSectionTitle>获取帮助</ShellMenuSectionTitle>
        <DropdownMenuItem className="p-0 focus:bg-transparent" asChild>
          <a href="mailto:support@wave.local" className="menu-item inactive">
            <ShellMenuItemLabel icon="fa-pencil">发送反馈</ShellMenuItemLabel>
          </a>
        </DropdownMenuItem>
        <DropdownMenuItem className="p-0 focus:bg-transparent" asChild>
          <a
            href="https://github.com"
            target="_blank"
            rel="noopener noreferrer"
            className="menu-item inactive"
          >
            <ShellMenuItemLabel icon="fa-bug">报告问题</ShellMenuItemLabel>
          </a>
        </DropdownMenuItem>
        <LockedHelpRow icon="fa-envelope" label="邮件支持" />
        <LockedHelpRow icon="fa-comment-dots" label="在线聊天" />
        <LockedHelpRow icon="fa-video" label="专家咨询" />
      </ShellMenuPanel>
    </DropdownMenu>
  );
}
