/** Match pathname against exact path or prefix (e.g. /deploy/foo). */
export function isPathPrefixActive(pathname: string, paths: string[]): boolean {
  return paths.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );
}
