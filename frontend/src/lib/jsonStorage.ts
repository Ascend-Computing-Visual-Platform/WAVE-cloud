export function loadStoredJson<T>(key: string, parse: (value: unknown) => T | null): T | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return parse(JSON.parse(raw) as unknown);
  } catch {
    return null;
  }
}

export function saveStoredJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore quota / private mode */
  }
}

export function loadStoredJsonArray<T>(
  key: string,
  isRow: (value: unknown) => value is T,
): T[] {
  const parsed = loadStoredJson(key, (value) => (Array.isArray(value) ? value : null));
  if (!parsed) return [];
  return parsed.filter(isRow);
}
