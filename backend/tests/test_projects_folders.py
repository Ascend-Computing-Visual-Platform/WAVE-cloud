"""项目与文件夹层级：列表过滤、创建归属。"""

from __future__ import annotations

import re

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.db_models import Project, ProjectFolder


def _register(client: TestClient, username: str = "folderuser") -> dict:
    client.post(
        "/api/auth/register",
        json={"username": username, "password": "secret12", "display_name": username},
    )
    res = client.post(
        "/api/auth/login",
        data={"username": username, "password": "secret12"},
    )
    return res.json()["data"]


def _headers(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def _workspace(client: TestClient, token: str, slug: str = "ws-folders") -> str:
    res = client.post(
        "/api/workspaces/",
        json={"slug": slug, "display_name": "Folder WS", "visibility": "private"},
        headers=_headers(token),
    )
    assert res.status_code == 200, res.text
    return slug


def test_list_projects_root_excludes_folder_children(
    client: TestClient, db: Session
) -> None:
    auth = _register(client)
    ws_slug = _workspace(client, auth["access_token"])
    h = _headers(auth["access_token"])

    folder_res = client.post(
        f"/api/workspaces/{ws_slug}/projects/folders",
        json={"name": "数据集"},
        headers=h,
    )
    assert folder_res.status_code == 200
    folder_slug = folder_res.json()["data"]["slug"]

    root_res = client.post(
        f"/api/workspaces/{ws_slug}/projects",
        json={"name": "根级项目"},
        headers=h,
    )
    assert root_res.status_code == 200

    nested_res = client.post(
        f"/api/workspaces/{ws_slug}/projects",
        json={"name": "文件夹内项目", "folder_slug": folder_slug},
        headers=h,
    )
    assert nested_res.status_code == 200

    root_list = client.get(f"/api/workspaces/{ws_slug}/projects", headers=h)
    assert root_list.status_code == 200
    root_names = {p["name"] for p in root_list.json()["data"]}
    assert root_names == {"根级项目"}

    folder_list = client.get(
        f"/api/workspaces/{ws_slug}/projects?group={folder_slug}",
        headers=h,
    )
    assert folder_list.status_code == 200
    folder_names = {p["name"] for p in folder_list.json()["data"]}
    assert folder_names == {"文件夹内项目"}


def test_create_project_folder_slug_sets_folder_id(
    client: TestClient, db: Session
) -> None:
    auth = _register(client, "folderuser2")
    ws_slug = _workspace(client, auth["access_token"], "ws-folders-2")
    h = _headers(auth["access_token"])

    folder_res = client.post(
        f"/api/workspaces/{ws_slug}/projects/folders",
        json={"name": "子目录"},
        headers=h,
    )
    folder_id = folder_res.json()["data"]["id"]

    proj_res = client.post(
        f"/api/workspaces/{ws_slug}/projects",
        json={"name": "嵌套", "folder_slug": folder_res.json()["data"]["slug"]},
        headers=h,
    )
    assert proj_res.status_code == 200
    assert proj_res.json()["data"]["folder_id"] == folder_id

    row = db.query(Project).filter_by(slug=proj_res.json()["data"]["slug"]).one()
    assert row.folder_id == folder_id


def test_delete_folder_move_projects_to_parent(client: TestClient, db: Session) -> None:
    auth = _register(client, "folderuser3")
    ws_slug = _workspace(client, auth["access_token"], "ws-del-move")
    h = _headers(auth["access_token"])

    parent = client.post(
        f"/api/workspaces/{ws_slug}/projects/folders",
        json={"name": "父级"},
        headers=h,
    ).json()["data"]
    child = client.post(
        f"/api/workspaces/{ws_slug}/projects/folders",
        json={"name": "子级", "parent_slug": parent["slug"]},
        headers=h,
    ).json()["data"]

    proj = client.post(
        f"/api/workspaces/{ws_slug}/projects",
        json={"name": "子内项目", "folder_slug": child["slug"]},
        headers=h,
    )
    assert proj.status_code == 200

    del_res = client.request(
        "DELETE",
        f"/api/workspaces/{ws_slug}/projects/folders/{child['slug']}",
        json={"project_action": "move_to_parent"},
        headers=h,
    )
    assert del_res.status_code == 200
    assert del_res.json()["data"]["projects_moved"] == 1

    parent_list = client.get(
        f"/api/workspaces/{ws_slug}/projects?group={parent['slug']}",
        headers=h,
    ).json()["data"]
    assert {p["name"] for p in parent_list} == {"子内项目"}


def test_delete_folder_archive_projects(client: TestClient, db: Session) -> None:
    auth = _register(client, "folderuser4")
    ws_slug = _workspace(client, auth["access_token"], "ws-del-arch")
    h = _headers(auth["access_token"])

    folder = client.post(
        f"/api/workspaces/{ws_slug}/projects/folders",
        json={"name": "待删"},
        headers=h,
    ).json()["data"]
    client.post(
        f"/api/workspaces/{ws_slug}/projects",
        json={"name": "将归档", "folder_slug": folder["slug"]},
        headers=h,
    )

    del_res = client.request(
        "DELETE",
        f"/api/workspaces/{ws_slug}/projects/folders/{folder['slug']}",
        json={"project_action": "archive"},
        headers=h,
    )
    assert del_res.status_code == 200
    assert del_res.json()["data"]["projects_archived"] == 1

    folder_list = client.get(
        f"/api/workspaces/{ws_slug}/projects?group={folder['slug']}",
        headers=h,
    ).json()["data"]
    assert folder_list == []


def test_delete_folder_archive_removes_nested_folders(
    client: TestClient, db: Session
) -> None:
    auth = _register(client, "folderuser5")
    ws_slug = _workspace(client, auth["access_token"], "ws-del-arch-tree")
    h = _headers(auth["access_token"])

    parent = client.post(
        f"/api/workspaces/{ws_slug}/projects/folders",
        json={"name": "父"},
        headers=h,
    ).json()["data"]
    child = client.post(
        f"/api/workspaces/{ws_slug}/projects/folders",
        json={"name": "子", "parent_slug": parent["slug"]},
        headers=h,
    ).json()["data"]
    client.post(
        f"/api/workspaces/{ws_slug}/projects",
        json={"name": "父内", "folder_slug": parent["slug"]},
        headers=h,
    )
    client.post(
        f"/api/workspaces/{ws_slug}/projects",
        json={"name": "子内", "folder_slug": child["slug"]},
        headers=h,
    )

    del_res = client.request(
        "DELETE",
        f"/api/workspaces/{ws_slug}/projects/folders/{parent['slug']}",
        json={"project_action": "archive"},
        headers=h,
    )
    assert del_res.status_code == 200
    body = del_res.json()["data"]
    assert body["projects_archived"] == 2
    assert body["folders_deleted"] == 2

    assert db.query(ProjectFolder).filter_by(slug=parent["slug"]).count() == 0
    assert db.query(ProjectFolder).filter_by(slug=child["slug"]).count() == 0

    child_list = client.get(
        f"/api/workspaces/{ws_slug}/projects/folders?parent={parent['slug']}",
        headers=h,
    ).json()["data"]
    assert child_list == []


def test_delete_folder_archive_with_already_archived_project(
    client: TestClient, db: Session
) -> None:
    auth = _register(client, "folderuser7")
    ws_slug = _workspace(client, auth["access_token"], "ws-del-arch-pre")
    h = _headers(auth["access_token"])

    folder = client.post(
        f"/api/workspaces/{ws_slug}/projects/folders",
        json={"name": "待删"},
        headers=h,
    ).json()["data"]
    proj = client.post(
        f"/api/workspaces/{ws_slug}/projects",
        json={"name": "已归档", "folder_slug": folder["slug"]},
        headers=h,
    ).json()["data"]

    row = db.query(Project).filter_by(slug=proj["slug"]).one()
    row.archived_at = row.created_at
    db.commit()

    del_res = client.request(
        "DELETE",
        f"/api/workspaces/{ws_slug}/projects/folders/{folder['slug']}",
        json={"project_action": "archive"},
        headers=h,
    )
    assert del_res.status_code == 200
    assert del_res.json()["data"]["folders_deleted"] == 1
    assert db.query(ProjectFolder).filter_by(slug=folder["slug"]).count() == 0

    db.refresh(row)
    assert row.folder_id is None
    assert row.archived_at is not None


def test_delete_folder_move_with_already_archived_project(
    client: TestClient, db: Session
) -> None:
    auth = _register(client, "folderuser8")
    ws_slug = _workspace(client, auth["access_token"], "ws-del-move-pre")
    h = _headers(auth["access_token"])

    folder = client.post(
        f"/api/workspaces/{ws_slug}/projects/folders",
        json={"name": "待删"},
        headers=h,
    ).json()["data"]
    proj = client.post(
        f"/api/workspaces/{ws_slug}/projects",
        json={"name": "已归档", "folder_slug": folder["slug"]},
        headers=h,
    ).json()["data"]

    row = db.query(Project).filter_by(slug=proj["slug"]).one()
    row.archived_at = row.created_at
    db.commit()

    del_res = client.request(
        "DELETE",
        f"/api/workspaces/{ws_slug}/projects/folders/{folder['slug']}",
        json={"project_action": "move_to_parent"},
        headers=h,
    )
    assert del_res.status_code == 200
    assert db.query(ProjectFolder).filter_by(slug=folder["slug"]).count() == 0

    db.refresh(row)
    assert row.folder_id is None


def test_duplicate_project_slug_uses_random_suffix(
    client: TestClient, db: Session
) -> None:
    auth = _register(client, "folderuser6")
    ws_slug = _workspace(client, auth["access_token"], "ws-slug-rand")
    h = _headers(auth["access_token"])

    first = client.post(
        f"/api/workspaces/{ws_slug}/projects",
        json={"name": "项目 A", "slug": "my-project"},
        headers=h,
    )
    second = client.post(
        f"/api/workspaces/{ws_slug}/projects",
        json={"name": "项目 B", "slug": "my-project"},
        headers=h,
    )
    assert first.status_code == 200
    assert second.status_code == 200
    slug1 = first.json()["data"]["slug"]
    slug2 = second.json()["data"]["slug"]
    slug_pattern = re.compile(r"^my-project-[a-z0-9]{12}$")
    assert slug_pattern.fullmatch(slug1)
    assert slug_pattern.fullmatch(slug2)
    assert slug2 != slug1
