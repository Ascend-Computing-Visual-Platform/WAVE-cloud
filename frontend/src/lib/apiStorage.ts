/**
 * API-backed persistent storage utilities.
 *
 * Replaces direct localStorage usage with backend UserPreference API calls.
 * Features:
 * - In-memory cache for synchronous reads (populated on first async load)
 * - Debounced writes to avoid flooding the API
 * - Legacy localStorage migration on first load
 * - Write-through: updates cache immediately, persists async
 */
import { deletePreference, getPreference, updatePreference } from "@/api/preferences";

// ---------------------------------------------------------------------------
// In-memory cache
// ---------------------------------------------------------------------------
const cache = new Map<string, unknown>();
const hydrated = new Set<string>();
const hydratePromises = new Map<string, Promise<unknown>>();

// ---------------------------------------------------------------------------
// Debounce state
// ---------------------------------------------------------------------------
const pendingWrites = new Map<string, ReturnType<typeof setTimeout>>();
const latestValues = new Map<string, unknown>();
const WRITE_DEBOUNCE_MS = 300;

// ---------------------------------------------------------------------------
// Legacy localStorage migration helpers
// ---------------------------------------------------------------------------
const LEGACY_PREFIXES = [
  "wave:",
  "active_workspace_slug",
  "projectOnboarding:",
  "annotateBoard:",
  "teamMember:",
  "workflow:",
] as const;

function tryLegacyMigration(prefKey: string): unknown {
  if (typeof localStorage === "undefined") return undefined;

  // Direct key match
  const direct = localStorage.getItem(prefKey);
  if (direct !== null) {
    try {
      const parsed = JSON.parse(direct);
      localStorage.removeItem(prefKey);
      return parsed;
    } catch {
      localStorage.removeItem(prefKey);
      return direct;
    }
  }

  // Try common legacy key patterns
  for (const prefix of LEGACY_PREFIXES) {
    const legacyKey = `${prefix}${prefKey}`;
    const raw = localStorage.getItem(legacyKey);
    if (raw !== null) {
      try {
        const parsed = JSON.parse(raw);
        localStorage.removeItem(legacyKey);
        return parsed;
      } catch {
        localStorage.removeItem(legacyKey);
        return raw;
      }
    }
  }

  return undefined;
}

// ---------------------------------------------------------------------------
// Core API
// ---------------------------------------------------------------------------

/**
 * Hydrate a key from the backend API into the in-memory cache.
 * Returns the cached value. Only fetches from API once per key.
 */
export async function hydrateApiStoredValue<T = unknown>(
  key: string,
  parse?: (value: unknown) => T | null,
): Promise<T | null> {
  if (hydrated.has(key)) {
    return (cache.get(key) as T) ?? null;
  }

  const existing = hydratePromises.get(key);
  if (existing) return (await existing) as T | null;

  const task = (async () => {
    hydrated.add(key);

    // Try backend API first
    try {
      const value = await getPreference(key);
      if (value !== null && value !== undefined) {
        const parsed = parse ? parse(value) : (value as T);
        if (parsed !== null && parsed !== undefined) {
          cache.set(key, parsed);
          return parsed;
        }
      }
    } catch { /* fall through */ }

    // Try legacy localStorage migration
    const legacy = tryLegacyMigration(key);
    if (legacy !== null && legacy !== undefined) {
      const parsed = parse ? parse(legacy) : (legacy as T);
      if (parsed !== null && parsed !== undefined) {
        cache.set(key, parsed);
        // Fire-and-forget write to backend
        void updatePreference(key, parsed).catch(() => {});
        return parsed;
      }
    }

    return null;
  })();

  hydratePromises.set(key, task);
  try {
    return await task;
  } finally {
    hydratePromises.delete(key);
  }
}

/**
 * Synchronous read from in-memory cache.
 * Returns undefined if not yet hydrated.
 */
export function getApiStoredValue<T = unknown>(key: string): T | undefined {
  return cache.get(key) as T | undefined;
}

/**
 * Synchronous read with fallback. Returns fallback if not yet hydrated.
 */
export function getApiStoredValueOr<T>(key: string, fallback: T): T {
  const cached = cache.get(key);
  return cached !== undefined ? (cached as T) : fallback;
}

/**
 * Write a value to the cache and debounce-persist to backend API.
 */
export function setApiStoredValue(key: string, value: unknown): void {
  cache.set(key, value);

  latestValues.set(key, value);
  const existing = pendingWrites.get(key);
  if (existing) clearTimeout(existing);

  const timer = setTimeout(() => {
    pendingWrites.delete(key);
    const latest = latestValues.get(key);
    latestValues.delete(key);
    if (latest === undefined) return;

    void updatePreference(key, latest).catch(() => {
      // Silently ignore — value remains in cache
    });
  }, WRITE_DEBOUNCE_MS);

  pendingWrites.set(key, timer);
}

/**
 * Delete a value from cache and backend API.
 */
export function deleteApiStoredValue(key: string): void {
  cache.delete(key);

  const existing = pendingWrites.get(key);
  if (existing) {
    clearTimeout(existing);
    pendingWrites.delete(key);
    latestValues.delete(key);
  }

  void deletePreference(key).catch(() => {});
}

/**
 * Flush all pending debounced writes immediately.
 */
export function flushPendingApiWrites(): void {
  for (const [key, timer] of pendingWrites) {
    clearTimeout(timer);
    const value = latestValues.get(key);
    pendingWrites.delete(key);
    latestValues.delete(key);
    if (value === undefined) continue;

    void updatePreference(key, value).catch(() => {});
  }
}

// Auto-flush on page unload
if (typeof window !== "undefined") {
  window.addEventListener("beforeunload", flushPendingApiWrites);
}
