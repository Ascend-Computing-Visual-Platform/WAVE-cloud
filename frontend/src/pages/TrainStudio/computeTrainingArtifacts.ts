export type ComputeArtifactView = {
  name?: string;
  path?: string;
};

export function readComputeArtifacts(rawArtifacts: unknown): ComputeArtifactView[] {
  if (!Array.isArray(rawArtifacts)) return [];

  const artifactsByName = new Map<string, ComputeArtifactView>();
  rawArtifacts.forEach((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return;
    const artifact = item as Record<string, unknown>;
    const parsed = {
      name: typeof artifact.name === "string" ? artifact.name : undefined,
      path: typeof artifact.path === "string" ? artifact.path : undefined,
    };
    const identity = (parsed.name || parsed.path || "").trim().toLocaleLowerCase();
    if (!identity) return;

    const existing = artifactsByName.get(identity);
    if (!existing || artifactPathDepth(parsed.path) < artifactPathDepth(existing.path)) {
      artifactsByName.set(identity, parsed);
    }
  });
  return [...artifactsByName.values()];
}

function artifactPathDepth(path?: string): number {
  if (!path) return Number.MAX_SAFE_INTEGER;
  const withoutScheme = path.replace(/^[a-z]+:\/\//i, "");
  return withoutScheme.split("/").filter(Boolean).length;
}
