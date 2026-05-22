import { Menu, MenuButton, MenuItem } from "@headlessui/react";
import { Link, useNavigate } from "react-router-dom";
import { disconnectSocket } from "@/socket/socketClient";
import { ShellMenuItemLabel } from "./ShellMenuItemLabel";
import {
  ShellMenuDivider,
  ShellMenuPanel,
  ShellMenuSectionTitle,
} from "./ShellMenuPanel";
import { ShellUserAvatar } from "./ShellUserAvatar";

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
  const username = localStorage.getItem("username") ?? "用户";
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
    <Menu as="div" className="headless-menu accountDropdown group relative hidden w-full md:flex">
      <MenuButton className="accountButton bottom group w-full">
        <ShellUserAvatar username={username} avatarUrl={avatarUrl} size="small" />
        <i className="chevron far fa-chevron-right fa-fw pr-1 !text-[10px] text-gray-400 group-hover:text-white" />
      </MenuButton>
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
        <MenuItem>
          <Link to="/workspace-settings/members" className="menu-item inactive">
            <ShellMenuItemLabel icon="fa-user">账户设置</ShellMenuItemLabel>
          </Link>
        </MenuItem>
        <MenuItem>
          <button type="button" className="menu-item inactive" onClick={signOut}>
            <ShellMenuItemLabel icon="fa-right-from-bracket">退出登录</ShellMenuItemLabel>
          </button>
        </MenuItem>
        <ShellMenuDivider />
        <ShellMenuSectionTitle>资源</ShellMenuSectionTitle>
        {RESOURCE_LINKS.map((link) => (
          <MenuItem key={link.label}>
            <a
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
              className="menu-item inactive"
            >
              <ShellMenuItemLabel icon={link.icon}>{link.label}</ShellMenuItemLabel>
            </a>
          </MenuItem>
        ))}
        <ShellMenuDivider />
        <ShellMenuSectionTitle>获取帮助</ShellMenuSectionTitle>
        <MenuItem>
          <a href="mailto:support@wave.local" className="menu-item inactive">
            <ShellMenuItemLabel icon="fa-pencil">发送反馈</ShellMenuItemLabel>
          </a>
        </MenuItem>
        <MenuItem>
          <a
            href="https://github.com"
            target="_blank"
            rel="noopener noreferrer"
            className="menu-item inactive"
          >
            <ShellMenuItemLabel icon="fa-bug">报告问题</ShellMenuItemLabel>
          </a>
        </MenuItem>
        <LockedHelpRow icon="fa-envelope" label="邮件支持" />
        <LockedHelpRow icon="fa-comment-dots" label="在线聊天" />
        <LockedHelpRow icon="fa-video" label="专家咨询" />
      </ShellMenuPanel>
    </Menu>
  );
}
