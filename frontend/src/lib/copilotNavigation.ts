const projectRoute = /^\/projects\/[^/]+\/(?:upload|annotate|dataset)$/;

export function allowedCopilotNavigationPath(path: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(path);
  } catch {
    return null;
  }
  if (!decoded.startsWith("/") || decoded.startsWith("//") || decoded.includes("..") || decoded.startsWith("/api")) return null;
  return decoded === "/copilot" || projectRoute.test(decoded) ? decoded : null;
}

export function isAllowedCopilotNavigation(path: string): boolean {
  return allowedCopilotNavigationPath(path) !== null;
}
