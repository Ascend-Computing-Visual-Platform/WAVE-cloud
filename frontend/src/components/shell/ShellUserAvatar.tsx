import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

export function ShellUserAvatar({
  username,
  avatarUrl,
  email,
  size = "small",
}: {
  username: string;
  avatarUrl?: string | null;
  email?: string | null;
  size?: "small" | "medium";
}) {
  const avatarSize = size === "medium" ? "default" : "sm";

  return (
    <div className="flex min-w-0 flex-1 items-center gap-2">
      <Avatar size={avatarSize} className="shrink-0">
        {avatarUrl ? (
          <AvatarImage src={avatarUrl} alt={username} />
        ) : null}
        <AvatarFallback className="text-xs font-semibold">
          {username.slice(0, 1).toUpperCase()}
        </AvatarFallback>
      </Avatar>
      <div className="min-w-0 flex flex-col gap-0.5">
        <span
          className={cn(
            "truncate font-medium text-foreground",
            size === "medium" ? "text-sm" : "text-xs",
          )}
        >
          {username}
        </span>
        {email && size === "medium" ? (
          <span className="truncate text-xs text-muted-foreground">{email}</span>
        ) : null}
      </div>
    </div>
  );
}
