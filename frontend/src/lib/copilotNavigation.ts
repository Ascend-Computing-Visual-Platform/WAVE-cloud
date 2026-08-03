const projectRoute = /^\/projects\/([A-Za-z0-9][A-Za-z0-9_-]{0,63})\/(?:upload|annotate|dataset)$/;

export function allowedCopilotNavigationPath(path: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(path);
  } catch {
    return null;
  }
  const hasControlCharacter = [...decoded].some((character) => {
    const code = character.charCodeAt(0);
    return code <= 31 || code === 127;
  });
  if (
    !decoded.startsWith("/")
    || decoded.startsWith("//")
    || decoded.includes("..")
    || /%[0-9A-Fa-f]{2}/.test(decoded)
    || /[\\?#]/.test(decoded)
    || hasControlCharacter
    || decoded.startsWith("/api")
  ) return null;
  return decoded === "/copilot" || projectRoute.test(decoded) ? decoded : null;
}

export function isAllowedCopilotNavigation(path: string): boolean {
  return allowedCopilotNavigationPath(path) !== null;
}
