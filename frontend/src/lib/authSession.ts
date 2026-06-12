import { disconnectSocket } from "@/socket/socketClient";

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
  disconnectSocket();
}
