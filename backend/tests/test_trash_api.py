"""工作区回收站 API 测试。"""

from __future__ import annotations

from fastapi.testclient import TestClient


def _get_ws_slug(client: TestClient, headers: dict[str, str]) -> str:
    listed = client.get("/api/workspaces/", headers=headers)
    assert listed.status_code == 200
    return listed.json()["data"][0]["slug"]


def test_trash_empty(client: TestClient, auth_headers: dict[str, str]) -> None:
    ws_slug = _get_ws_slug(client, auth_headers)
    res = client.get(f"/api/workspaces/{ws_slug}/trash", headers=auth_headers)
    assert res.status_code == 200
    data = res.json()["data"]
    assert data["count"] == 0
    assert data["items"] == []


def test_trash_project_restore_and_purge(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    ws_slug = _get_ws_slug(client, auth_headers)

    # 创建项目
    proj = client.post(
        f"/api/workspaces/{ws_slug}/projects/",
        headers=auth_headers,
        json={"name": "回收站测试项目", "project_type": "object-detection"},
    )
    assert proj.status_code == 200
    proj_id = str(proj.json()["data"]["id"])

    # 归档项目 → 回收站
    project_slug = proj.json()["data"]["slug"]
    archived = client.post(
        f"/api/workspaces/{ws_slug}/projects/{project_slug}/archive",
        headers=auth_headers,
    )
    assert archived.status_code == 200

    # 验证回收站有内容
    trash = client.get(f"/api/workspaces/{ws_slug}/trash", headers=auth_headers)
    assert trash.status_code == 200
    items = trash.json()["data"]["items"]
    assert len(items) == 1
    assert items[0]["type"] == "project"
    assert items[0]["id"] == proj_id

    # 恢复项目
    restored = client.post(
        f"/api/workspaces/{ws_slug}/trash/project/restore?item_id={proj_id}",
        headers=auth_headers,
    )
    assert restored.status_code == 200
    assert restored.json()["data"]["restored"] is True

    # 回收站应为空
    trash2 = client.get(f"/api/workspaces/{ws_slug}/trash", headers=auth_headers)
    assert trash2.json()["data"]["count"] == 0

    # 再次归档并永久清除
    proj2_slug = client.get(
        f"/api/workspaces/{ws_slug}/projects/", headers=auth_headers
    ).json()["data"][0]["slug"]
    client.post(
        f"/api/workspaces/{ws_slug}/projects/{proj2_slug}/archive",
        headers=auth_headers,
    )
    trash3 = client.get(f"/api/workspaces/{ws_slug}/trash", headers=auth_headers)
    purge_id = trash3.json()["data"]["items"][0]["id"]

    purged = client.delete(
        f"/api/workspaces/{ws_slug}/trash/project?item_id={purge_id}",
        headers=auth_headers,
    )
    assert purged.status_code == 200
    assert purged.json()["data"]["purged"] is True

    # 回收站应为空
    trash4 = client.get(f"/api/workspaces/{ws_slug}/trash", headers=auth_headers)
    assert trash4.json()["data"]["count"] == 0


def test_trash_restore_nonexistent_returns_404(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    ws_slug = _get_ws_slug(client, auth_headers)
    res = client.post(
        f"/api/workspaces/{ws_slug}/trash/project/restore?item_id=99999",
        headers=auth_headers,
    )
    assert res.status_code == 404


def test_trash_purge_nonexistent_returns_404(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    ws_slug = _get_ws_slug(client, auth_headers)
    res = client.delete(
        f"/api/workspaces/{ws_slug}/trash/project?item_id=99999",
        headers=auth_headers,
    )
    assert res.status_code == 404


def test_trash_unsupported_type_returns_400(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    ws_slug = _get_ws_slug(client, auth_headers)
    res = client.post(
        f"/api/workspaces/{ws_slug}/trash/invalid_type/restore?item_id=1",
        headers=auth_headers,
    )
    assert res.status_code == 400
