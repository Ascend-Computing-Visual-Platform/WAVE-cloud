export function normalizeSiblingName(name: string): string {
  return name.trim().toLowerCase();
}

export function isSiblingNameTaken(name: string, siblings: readonly string[]): boolean {
  const normalized = normalizeSiblingName(name);
  if (!normalized) return false;
  return siblings.some((sibling) => normalizeSiblingName(sibling) === normalized);
}
