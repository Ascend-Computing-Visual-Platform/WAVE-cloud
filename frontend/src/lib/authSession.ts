const AUTH_STORAGE_KEYS = [
  "access_token",
  "username",
  "avatar_url",
  "user_email",
  "auth_provider",
] as const;

export function clearAuthSession(): void {
  for (const key of AUTH_STORAGE_KEYS) {
    localStorage.removeItem(key);
  }
  // 延迟导入：socket.io-client 仅在用到时加载（退出登录是低频操作）
  import("@/socket/socketClient")
    .then(({ disconnectSocket }) => disconnectSocket())
    .catch(() => {});
}
