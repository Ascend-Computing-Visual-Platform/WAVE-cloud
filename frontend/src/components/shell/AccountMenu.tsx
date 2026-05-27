import { useNavigate } from "react-router-dom";
import { DropdownMenu, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { getSessionUsername } from "@/lib/sessionUser";
import { clearAuthSession } from "@/lib/authSession";
import { ShellListMenuItem } from "./ShellListMenuItem";
import {
  ShellMenuDivider,
  ShellMenuPanel,
  ShellMenuScroll,
  ShellMenuSectionTitle,
} from "./ShellMenuPanel";
import { useShellNavStore } from "@/stores/shellNavStore";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  shellListItemClass,
  shellMenuIcon,
  shellMenuIconClass,
  shellNavRailItemClass,
  shellNavTrailingIconClass,
} from "./shellNavLinkClass";
import { ShellNavTooltip } from "./ShellNavRailUi";
import { ShellUserAvatar } from "./ShellUserAvatar";
import { ThemeToggle } from "./ThemeToggle";
import { cn } from "@/lib/utils";

const RESOURCE_LINKS = [
  { href: "https://github.com", label: "文档", icon: "fa-book" },
  { href: "https://github.com", label: "社区论坛", icon: "fa-comments" },
  { href: "https://github.com", label: "更新日志", icon: "fa-list-check" },
] as const;

function LockedHelpRow({ icon, label }: { icon: string; label: string }) {
  return (
    <div className="flex items-center" role="menuitem" aria-disabled="true" aria-label={label}>
      <div
        className={cn(
          shellListItemClass({ disabled: true }),
          "pointer-events-none flex-1 opacity-[0.38]",
        )}
      >
        <i className={cn(shellMenuIcon(icon), shellMenuIconClass())} aria-hidden />
        <span className="min-w-0 flex-1 truncate">{label}</span>
      </div>
      <div className="mr-3 flex shrink-0 items-center justify-center" aria-hidden>
        <span className="flex size-6 items-center justify-center rounded-[var(--radius-xs)] bg-[var(--color-credits-bg)] text-[var(--color-credits-border)]">
          <i className="fas fa-lock text-[0.625rem]" />
        </span>
      </div>
    </div>
  );
}

export function AccountMenu() {
  const collapsed = useShellNavStore((s) => s.collapsed);
  const navigate = useNavigate();
  const username = getSessionUsername();
  const avatarUrl = localStorage.getItem("avatar_url");
  const email = localStorage.getItem("user_email");

  function signOut() {
    clearAuthSession();
    void navigate("/login", { replace: true });
  }

  return (
    <DropdownMenu>
      <ShellNavTooltip label={username}>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className={cn(
              "shell-account-trigger mx-1.5 hidden min-w-0 items-center gap-2 rounded-full px-2.5 py-2 text-left transition-colors hover:bg-[var(--state-hover)] focus:outline-none focus-visible:ring-2 focus-visible:ring-ring md:flex data-[state=open]:bg-[var(--state-hover)]",
              collapsed
                ? cn(shellNavRailItemClass(false), "!mx-auto !size-12 !p-0 justify-center")
                : "h-auto w-[calc(100%-0.75rem)] justify-between",
            )}
            aria-label={username}
          >
            <Avatar size="sm" className="shell-account-avatar-collapsed hidden size-7 shrink-0">
              {avatarUrl ? <AvatarImage src={avatarUrl} alt={username} /> : null}
              <AvatarFallback className="text-xs font-semibold">
                {username.slice(0, 1).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <span className="shell-account-expanded shell-nav-link-text min-w-0 flex-1">
              <ShellUserAvatar username={username} avatarUrl={avatarUrl} size="small" />
            </span>
            <i className={cn(shellNavTrailingIconClass, "pr-0.5")} aria-hidden />
          </button>
        </DropdownMenuTrigger>
      </ShellNavTooltip>
      <ShellMenuPanel anchor="right end" variant="account">
        <ShellMenuScroll>
          <div
            className={cn(
              shellListItemClass(),
              "!cursor-default hover:bg-transparent active:bg-transparent",
            )}
            role="none"
          >
            <ShellUserAvatar
              username={username}
              avatarUrl={avatarUrl}
              email={email}
              size="medium"
            />
          </div>

          <ShellMenuDivider />

          <ShellListMenuItem to="/workspace-settings/account" icon="fa-user" label="账户设置" />
          <ShellListMenuItem icon="fa-right-from-bracket" label="退出登录" onClick={signOut} />

          <ShellMenuDivider />

          <div className="px-3 py-2">
            <ThemeToggle compact />
          </div>

          <ShellMenuDivider />

          <ShellMenuSectionTitle>资源</ShellMenuSectionTitle>
          {RESOURCE_LINKS.map((link) => (
            <ShellListMenuItem
              key={link.label}
              href={link.href}
              external
              icon={link.icon}
              label={link.label}
            />
          ))}

          <ShellMenuDivider />

          <ShellMenuSectionTitle>获取帮助</ShellMenuSectionTitle>
          <ShellListMenuItem href="mailto:support@wave.local" icon="fa-pen" label="发送反馈" />
          <ShellListMenuItem
            href="https://github.com"
            external
            icon="fa-bug"
            label="报告问题"
          />
          <LockedHelpRow icon="fa-envelope" label="邮件支持" />
          <LockedHelpRow icon="fa-comment-dots" label="在线聊天" />
          <LockedHelpRow icon="fa-video" label="专家咨询" />
        </ShellMenuScroll>
      </ShellMenuPanel>
    </DropdownMenu>
  );
}
