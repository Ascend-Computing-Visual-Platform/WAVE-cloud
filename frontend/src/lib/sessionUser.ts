const USERNAME_KEY = "username";

export function getSessionUsername(fallback = "用户"): string {
  try {
    return localStorage.getItem(USERNAME_KEY)?.trim() || fallback;
  } catch {
    return fallback;
  }
}
