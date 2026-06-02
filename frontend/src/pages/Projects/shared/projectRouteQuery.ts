/** 项目子路由与工作区列表之间共用的 query（workspace / group）。 */

export type ProjectRouteQuery = {
  workspace?: string;
  group?: string;
};

export function projectRouteQueryFromSearch(
  search: URLSearchParams | { get: (key: string) => string | null },
): ProjectRouteQuery {
  const workspace = search.get("workspace");
  const group = search.get("group");
  return {
    workspace: workspace ?? undefined,
    group: group ?? undefined,
  };
}

export function buildProjectRouteQuery(query: ProjectRouteQuery): string {
  const params = new URLSearchParams();
  if (query.workspace) params.set("workspace", query.workspace);
  if (query.group) params.set("group", query.group);
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

export function buildProjectsListHref(query: ProjectRouteQuery = {}): string {
  return `/projects${buildProjectRouteQuery(query)}`;
}

export function buildProjectSegmentHref(
  projectSlug: string,
  segment: string,
  query: ProjectRouteQuery = {},
): string {
  return `/projects/${encodeURIComponent(projectSlug)}/${segment}${buildProjectRouteQuery(query)}`;
}
