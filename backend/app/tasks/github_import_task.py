"""GitHub 仓库导入后的权限同步。"""

from __future__ import annotations

import json
from datetime import UTC, datetime

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db_models import (
    GithubImportJob,
    Project,
    ProjectCollaborator,
    Team,
    TeamMember,
    TeamProjectPermission,
    User,
    Workspace,
    WorkspaceMember,
)
from app.routers._workspace_utils import normalize_slug, unique_slug_in_workspace

_GITHUB_PERM_MAP = {
    "admin": "admin",
    "maintain": "admin",
    "push": "write",
    "pull": "read",
    "triage": "read",
    "read": "read",
}


def sync_github_permissions(db: Session, import_job_id: str) -> None:
    job = db.get(GithubImportJob, import_job_id)
    if not job:
        raise ValueError(f"import job {import_job_id} not found")
    job.status = "running"
    db.add(job)
    db.commit()

    try:
        if not job.github_token:
            raise ValueError("missing github_token on import job")
        if not job.project_id:
            raise ValueError("import job has no project_id")

        project = db.get(Project, job.project_id)
        if not project:
            raise ValueError("project not found")
        ws = db.get(Workspace, job.workspace_id)
        actor_id = ws.owner_id if ws else project.created_by

        member_map: dict[str, str] = {}
        if job.member_email_map_json:
            member_map = json.loads(job.member_email_map_json)

        owner, repo = _parse_repo(job.github_repo)
        headers = {
            "Authorization": f"Bearer {job.github_token}",
            "Accept": "application/vnd.github+json",
        }

        with httpx.Client(timeout=30.0) as client:
            repo_resp = client.get(
                f"https://api.github.com/repos/{owner}/{repo}",
                headers=headers,
            )
            if repo_resp.status_code >= 400:
                raise RuntimeError(f"github repo fetch failed: {repo_resp.status_code}")
            repo_data = repo_resp.json()
            project.visibility = "public" if repo_data.get("private") is False else "private"
            db.add(project)

            collab_resp = client.get(
                f"https://api.github.com/repos/{owner}/{repo}/collaborators",
                headers=headers,
                params={"per_page": 100},
            )
            if collab_resp.status_code >= 400:
                raise RuntimeError(
                    f"github collaborators failed: {collab_resp.status_code}"
                )
            for gh_user in collab_resp.json():
                login = gh_user.get("login", "")
                email = member_map.get(login) or gh_user.get("email")
                if not email:
                    continue
                wave_user = db.execute(
                    select(User).where(User.email == email)
                ).scalar_one_or_none()
                if not wave_user:
                    continue
                perm = _GITHUB_PERM_MAP.get(
                    gh_user.get("role_name") or "read", "read"
                )
                _upsert_collaborator(db, project.id, wave_user.id, perm, actor_id)

            team_mapping: list[dict] = []
            if job.team_mapping_json:
                team_mapping = json.loads(job.team_mapping_json)

            for tm in team_mapping:
                gh_slug = tm.get("github_team_slug") or tm.get("github_team")
                wave_slug = tm.get("wave_team_slug") or normalize_slug(
                    gh_slug or "team"
                )
                if not gh_slug:
                    continue
                team = db.execute(
                    select(Team).where(
                        Team.workspace_id == job.workspace_id,
                        Team.slug == wave_slug,
                    )
                ).scalar_one_or_none()
                if not team:
                    team = Team(
                        workspace_id=job.workspace_id,
                        name=wave_slug.replace("-", " ").title(),
                        slug=unique_slug_in_workspace(
                            db, Team, job.workspace_id, wave_slug
                        ),
                        visibility="visible",
                        created_by=actor_id,
                    )
                    db.add(team)
                    db.flush()

                team_perm = tm.get("permission", "read")
                _upsert_team_project(db, team.id, project.id, team_perm)

                members_resp = client.get(
                    f"https://api.github.com/orgs/{owner}/teams/{gh_slug}/members",
                    headers=headers,
                    params={"per_page": 100},
                )
                if members_resp.status_code >= 400:
                    continue
                for m in members_resp.json():
                    login = m.get("login", "")
                    email = member_map.get(login)
                    if not email:
                        continue
                    u = db.execute(
                        select(User).where(User.email == email)
                    ).scalar_one_or_none()
                    if not u:
                        continue
                    if not db.execute(
                        select(WorkspaceMember).where(
                            WorkspaceMember.workspace_id == job.workspace_id,
                            WorkspaceMember.user_id == u.id,
                        )
                    ).scalar_one_or_none():
                        continue
                    existing_tm = db.execute(
                        select(TeamMember).where(
                            TeamMember.team_id == team.id,
                            TeamMember.user_id == u.id,
                        )
                    ).scalar_one_or_none()
                    if not existing_tm:
                        db.add(
                            TeamMember(
                                team_id=team.id,
                                user_id=u.id,
                                role="member",
                                added_by=actor_id,
                            )
                        )

        job.status = "done"
        job.completed_at = datetime.now(UTC)
        job.error_message = None
        db.add(job)
        db.commit()
    except Exception as e:
        job.status = "failed"
        job.error_message = str(e)[:2000]
        job.completed_at = datetime.now(UTC)
        db.add(job)
        db.commit()
        raise


def _parse_repo(github_repo: str) -> tuple[str, str]:
    s = github_repo.strip().rstrip("/")
    if s.startswith("https://github.com/"):
        s = s.replace("https://github.com/", "")
    parts = s.split("/")
    if len(parts) < 2:
        raise ValueError(f"invalid github_repo: {github_repo}")
    return parts[-2], parts[-1]


def _upsert_collaborator(
    db: Session, project_id: int, user_id: int, permission: str, added_by: int
) -> None:
    row = db.execute(
        select(ProjectCollaborator).where(
            ProjectCollaborator.project_id == project_id,
            ProjectCollaborator.user_id == user_id,
        )
    ).scalar_one_or_none()
    if row:
        row.permission = permission
        db.add(row)
    else:
        db.add(
            ProjectCollaborator(
                project_id=project_id,
                user_id=user_id,
                permission=permission,
                added_by=added_by,
            )
        )


def _upsert_team_project(
    db: Session, team_id: int, project_id: int, permission: str
) -> None:
    perm = permission if permission in ("read", "write", "admin") else "read"
    row = db.execute(
        select(TeamProjectPermission).where(
            TeamProjectPermission.team_id == team_id,
            TeamProjectPermission.project_id == project_id,
        )
    ).scalar_one_or_none()
    if row:
        row.permission = perm
        db.add(row)
    else:
        db.add(
            TeamProjectPermission(
                team_id=team_id, project_id=project_id, permission=perm
            )
        )
