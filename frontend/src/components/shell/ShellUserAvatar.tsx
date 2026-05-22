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
  const circleClass = size === "medium" ? "medium" : "small";
  return (
    <div className="UserAvatar min-w-0 cursor-default">
      <div
        className={`avatarCircle relative ${circleClass} border-none ring-1 ring-gray-300 ring-opacity-30`}
      >
        {avatarUrl ? (
          <img
            src={avatarUrl}
            alt={username}
            className="h-full w-full rounded-full object-cover"
          />
        ) : (
          <span className="text-xs font-semibold text-gray-600">
            {username.slice(0, 1).toUpperCase()}
          </span>
        )}
      </div>
      <div className="userInfo min-w-0">
        <div className="displayName userName truncate">{username}</div>
        {email && size === "medium" ? (
          <div className="displayEmail truncate text-gray-500">{email}</div>
        ) : null}
      </div>
    </div>
  );
}
