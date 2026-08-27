# Prompt 03 — Workspaces, Teams, Roles, Permissions, Tiers

> **Role:** Build the multi-tenancy & governance layer of WAVE-cloud: workspace CRUD,
> members/invites/join, plan tiers with feature gating (402), usage, audit logs,
> teams + team-project permissions, custom roles, trash (soft-delete/restore/purge),
> activity feed, system logs API, workspace data sources, and the billing schema
> stubs (subscription/packs/invoices — schema + honest stubs only, no real payments).
> Follow `00-global-conventions.md`.
> **Needs from 01/02:** models (`Workspace`, `WorkspaceTierConfig`, `WorkspaceMember`,
> `WorkspaceInvite`, `CustomRole`, `Subscription`, `Team`, `TeamMember`,
> `TeamProjectPermission`, `SystemLog`, `BillingAccount/Ledger/PrepaidPack/Invoice`,
> `WorkspaceDataSource`, `User`), `get_current_user`, `auth_utils`, `UserPreference`.
> **Exports to:** 04–10 (`permission_resolver` helpers, `tier_errors`, workspace-scoped
> dependencies, `ensure_tier_schema`, `default_workspace`).

## 1. Deliverables

```
backend/app/
  services/permission_resolver.py   workspace/project permission resolution (single source of truth)
  services/workspaces.py            workspace lifecycle + usage
  services/workspace_tier.py        tier features, limits, upgrade path
  services/tier_errors.py           TierRequiredError / FeatureNotEnabledError / TierDowngradeBlockedError
  services/default_workspace.py     auto-create personal workspace on registration
  services/team_collaboration.py    teams + team-project permission application
  services/billing.py               ledger entries, mock grants, invoice stubs (labeled)
  services/activity.py              activity feed writer/reader
  services/preferences.py           (02 owns; re-export if needed)
  routers/workspaces.py             /api/v1/workspaces/*
  routers/teams.py                  /api/v1/workspaces/{ws}/teams/*
  routers/custom_roles.py           /api/v1/workspaces/{ws}/roles/*
  routers/trash.py                  /api/v1/workspaces/{ws}/trash + restore/purge
  routers/activity.py               /api/v1/activity/*
  routers/logs.py                   /api/v1/logs/* (SystemLog query)
  routers/_workspace_utils.py       shared helpers: resolve_workspace_by_slug, member check
  tests/test_workspaces_api.py, test_workspace_tier_api.py, test_workspace_tier.py,
       test_teams_routes.py, test_permissions.py, test_trash_api.py, test_trash_routes.py,
       test_default_workspace.py, test_workspace_delete.py, test_workspace_tier.py,
       test_activity(→ test_realtime_api.py), test_middleware.py (permission 403 paths)
```

## 2. Tier model (workspace_tier.py + tier_errors.py)

- `WorkspaceTier` enum: `free`, `pro`, `team`, `enterprise` (in `models/workspace.py`).
- `WorkspaceTierConfig`: per-tier limits — `max_projects`, `max_members`,
  `max_storage_bytes`, `features: dict[str, bool]` (e.g. `collaboration`,
  `cloud_training`, `agent`, `marketplace_publish`, `audit_logs`, `custom_roles`).
  Defaults table for the four tiers; workspace can override via
  `PATCH /workspaces/{slug}/tier/config` (owner only).
- `tier_errors.py`:
  - `TierRequiredError(required, current, upgrade_url)` → 402
    `{"ok": false, "error": "tier_required", "code": "TIER_REQUIRED",
      "data": {"required": ..., "current": ..., "upgrade_url": ...}}`
  - `FeatureNotEnabledError(feature)` → 403 `code: "FEATURE_NOT_ENABLED"`
  - `TierDowngradeBlockedError(blockers)` → 409 `code: "TIER_DOWNGRADE_BLOCKED"`
  - `require_tier(workspace, feature_name) -> None` raises `TierRequiredError` with the
    tier whose config enables the feature (nearest enabled tier for upgrade_url).
- Upgrade flow: `POST /workspaces/{slug}/billing/subscription/upgrade` — HONEST STUB:
  no real payment; in `simulation` mode it creates/updates the `Subscription` row,
  records a `BillingLedger` entry labeled `source: simulation`, and applies the tier.
  `cancel` returns to free. Guarded by `wave_compute_provider_mode`/feature flags; UI
  must show the simulation label (frontend part 10 uses `data.source`).

## 3. Endpoint surface — workspaces

| Method & path | Behavior |
|---|---|
| `POST /workspaces` | Create workspace (slug unique, name, tier=free). Owner becomes `WorkspaceMember(role="owner")`. Max 1 free workspace per user unless `WAVE_PRODUCTION`… (keep simple: allow multiple, tier limits apply). |
| `GET /workspaces` | List workspaces the current user belongs to + their role. |
| `GET /workspaces/{slug}` | Detail: config, member count, usage summary. 404 envelope `{"ok": false, "error": "workspace_not_found"}`; 403 `"forbidden"` for non-members. |
| `PUT /workspaces/{slug}` | Rename/description (owner/admin). |
| `DELETE /workspaces/{slug}` | Owner only. Soft-delete guard: refuses while projects exist unless `force`; then hard-deletes members, teams, projects (cascade into part 04 services), then workspace. |
| `GET/PATCH /workspaces/{slug}/tier` · `PATCH .../tier/config` | Tier read/change (owner), per-workspace config override. Downgrade raises `TierDowngradeBlockedError` when blockers (projects over new limit, members over limit, features in use) — compute blockers from real counts. |
| `GET /workspaces/{slug}/usage` | `{projects, members, storage_bytes, training_jobs_this_month, deployments}` vs limits; `within_limits: bool`. |
| `GET/POST /workspaces/{slug}/members` · `PATCH/DELETE .../members/{user_id}` | Member list, invite-by-email or direct-add, role change (owner/admin/member), remove. Permission: owner manages owner/admin; admin manages member. |
| `POST /workspaces/{slug}/invites` · `GET .../invites` | Create invite (token = secrets.token_urlsafe(32), expires 7d, role); list pending. |
| `POST /workspaces/join/{token}` | Join via invite; consumes invite; adds member with invite role; 404/410 `"invite_invalid"` on unknown/expired. |
| `GET /workspaces/{slug}/audit-logs` | Paginated `SystemLog`/audit rows scoped to workspace (feature-gated: `audit_logs`). |
| `GET /workspaces/{workspace_slug}/data-sources` (also POST/PATCH/DELETE) | `WorkspaceDataSource` CRUD (kind: obs/s3/api…, config stored encrypted). |
| `GET /workspaces/{slug}/billing/subscription` · `POST .../upgrade` · `POST .../cancel` · `GET .../billing/packs` · `POST .../billing/packs/purchase` · `GET .../billing/invoices` · `GET .../billing/invoices/{id}` | Billing schema surface; all writes labeled `source: simulation` unless a real provider is wired (never fake a real charge). Packs = `PrepaidPack` rows with mock balance grants when `compute_mock_grant_enabled`. |
| `GET /workspaces/{slug}/trash` · `POST .../trash/restore` · `DELETE .../trash` | Trash listing/restore/purge (projects soft-deleted via `deleted_at` — part 04). |

Also mount `routers/trash.py` at `/workspaces` prefix with the same `{workspace_slug}`
path segments (per `main.py` registration: `trash` under `/workspaces`).

## 4. Teams & custom roles

- `teams.py` (`/workspaces/{ws}/teams`): CRUD `Team` (slug unique per workspace),
  `GET/POST /{team_slug}/members`, `DELETE /{team_slug}/members/{user_id}`,
  `GET/PUT /{team_slug}/permissions` — grant/revoke `TeamProjectPermission`
  (project_id + permission level: view/edit/train/deploy/admin).
- `custom_roles.py` (`/workspaces/{ws}/roles`): CRUD `CustomRole` (name, slug,
  `permissions: [str]` — permission vocabulary shared with `permission_resolver`,
  e.g. `project.view`, `project.edit`, `dataset.annotate`, `training.create`,
  `deployment.create`, `workspace.manage`). Assignable to members via
  `PATCH /members/{user_id}` (`custom_role_id`).
- Permission application: a member's effective permission on a project =
  max(own membership, custom role permissions, any team permission whose team the
  member belongs to). Compute in `permission_resolver`.

## 5. permission_resolver.py (single source of truth)

```
get_workspace_member(db, workspace_id, user_id) -> WorkspaceMember | None
perm_at_least(perm: str, required: str) -> bool          # view < edit < train < deploy < admin
resolve_project_permission(db, workspace, user, project) -> str  # "admin"|"deploy"|"train"|"edit"|"view"|None
require_workspace_member(...)  -> FastAPI dependency (403 "forbidden" if not member)
require_project_permission(required: str) -> FastAPI dependency factory
require_feature(feature: str)  -> dependency that raises FeatureNotEnabledError / TierRequiredError
```
Project-level permission sources: owner of workspace = admin on everything; workspace
owner/admin role ⇒ admin; project owner ⇒ admin; collaborators (04) ⇒ their role;
team permissions; custom roles. Deny = 403 envelope `"forbidden"` (never leak existence
of other tenants' resources — 404 for cross-workspace lookups).

## 6. Activity feed & audit

- `activity.py` service: `record_activity(db, user_id, workspace_id, kind, summary, target_type, target_id, meta)` →
  rows consumed by `GET /activity` (user-scoped, paginated, optional workspace filter).
- `routers/activity.py`: `GET /api/v1/activity` + `GET /api/v1/activity?workspace_slug=...`.
- Audit events (agent/vela part 09 uses `AgentAuditEvent`; workspace audit uses
  `SystemLog` rows with `event` names like `member.role_changed`, `workspace.tier_changed`)
  — write them from the workspace mutation endpoints directly.
- Realtime: after mutations, `emit_activity_updated(owner_id, item)` (part 01 helper);
  `emit_team_activity(team_id, item)` for team-scoped events.

## 7. Default workspace & registration hook

- `default_workspace.py`: `ensure_default_workspace(db, user) -> Workspace` — personal
  workspace named after the user (`slugify(username)`), called by part 02's
  register endpoint and by `GET /auth/me` if missing (self-healing).
- On register: create + seed tier config row (free).

## 8. Acceptance criteria

1. Register a user → personal workspace auto-created; `/auth/me` includes it.
2. Invite → join round-trip; invite reuse → 410 `invite_invalid`; expiry honored.
3. Non-member access to workspace/project endpoints → 403 envelope; cross-workspace
   project id → 404.
4. Tier flow: free workspace hitting a `cloud_training`-gated endpoint → 402 with
   `upgrade_url`; upgrade (simulation) → feature works and ledger row labeled
   `source: simulation`; downgrade with existing projects beyond limit → 409 with blockers.
5. Teams: member added to team with `train` permission on project P can create
   training jobs on P but cannot delete P.
6. Trash: delete project → appears in trash (deleted_at set), restore works, purge
   deletes rows; restore after purge → 404.
7. `GET /logs` returns SystemLog rows; only members with `audit_logs` feature see them.
8. `pytest` for the listed test files green (including `test_workspace_delete.py` cascade
   and `test_permissions.py` matrix).

## 9. Non-goals

- No real payment gateway, no refunds, no invoicing PDFs — stubs only, always labeled.
- No per-workspace custom domain/SSO.
- Don't implement Redis-based distributed tier counters; in-process counts are fine
  (document the limitation).
