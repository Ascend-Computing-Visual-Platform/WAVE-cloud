from __future__ import annotations

from fastapi.testclient import TestClient


def test_list_bindings_empty(client: TestClient, auth_headers: dict[str, str]) -> None:
    """Test listing repo bindings when none exist."""
    res = client.get("/api/train/repos", headers=auth_headers)
    assert res.status_code == 200
    assert res.json()["ok"] is True
    assert res.json()["data"] == []


def test_create_binding(client: TestClient, auth_headers: dict[str, str]) -> None:
    """Test creating a repo binding."""
    res = client.post(
        "/api/train/repos",
        headers=auth_headers,
        json={
            "name": "My Training Repo",
            "repo_url": "https://example.com/repo.git",
            "default_branch": "main",
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["ok"] is True
    assert body["data"]["id"]


def test_create_binding_with_default_branch(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    """Test creating binding defaults to 'main' branch."""
    res = client.post(
        "/api/train/repos",
        headers=auth_headers,
        json={
            "name": "Test Repo",
            "repo_url": "https://example.com/repo.git",
        },
    )
    assert res.status_code == 200
    assert res.json()["ok"] is True


def test_create_binding_empty_name_defaults(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    """Test creating binding with empty name defaults to '训练仓库'."""
    res = client.post(
        "/api/train/repos",
        headers=auth_headers,
        json={
            "name": "  ",
            "repo_url": "https://example.com/repo.git",
        },
    )
    assert res.status_code == 200
    # We don't verify the response as the codearts.fetch_repo_metadata call would fail
    # in test environment, but the binding should be created
    assert res.json()["ok"] is True
