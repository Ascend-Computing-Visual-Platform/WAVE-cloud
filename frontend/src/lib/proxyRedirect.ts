const BACKEND_ONLY_HOSTS = new Set([
  "api",
  "web",
  "0.0.0.0",
  "127.0.0.1",
  "localhost",
]);

export function isBackendOnlyRedirectHost(hostname: string): boolean {
  return BACKEND_ONLY_HOSTS.has(hostname.toLowerCase());
}
