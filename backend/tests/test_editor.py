from __future__ import annotations

from fastapi.testclient import TestClient


def test_translate_dsl_empty(client: TestClient) -> None:
    """Test DSL translation with empty nodes."""
    res = client.post(
        "/api/model/dsl/translate",
        json={"version": 1, "nodes": [], "edges": []},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["ok"] is True
    assert "preview" in body["data"]
    assert "# empty graph" in body["data"]["preview"]
    assert body["data"]["commit_hint"] == "empty"


def test_translate_dsl_with_nodes(client: TestClient) -> None:
    """Test DSL translation with nodes."""
    nodes = [
        {"id": "node1", "type": "conv2d"},
        {"id": "node2", "type": "relu"},
    ]
    edges = [{"id": "edge1", "source": "node1", "target": "node2"}]

    res = client.post(
        "/api/model/dsl/translate",
        json={"version": 1, "nodes": nodes, "edges": edges},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["ok"] is True
    assert "preview" in body["data"]
    # Should mention nodes and edges in preview
    assert "2" in body["data"]["preview"] or "nodes" in body["data"]["preview"]


def test_validate_workflow_empty(client: TestClient) -> None:
    """Test workflow validation with empty workflow."""
    res = client.post(
        "/api/model/workflow/validate",
        json={"nodes": [], "edges": []},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["ok"] is True
    assert body["data"]["valid"] is True
    assert body["data"]["errors"] == []


def test_validate_workflow_valid_edges(client: TestClient) -> None:
    """Test workflow validation with valid edges."""
    nodes = [
        {"id": "node1"},
        {"id": "node2"},
    ]
    edges = [
        {"id": "edge1", "source": "node1", "target": "node2"},
    ]

    res = client.post(
        "/api/model/workflow/validate",
        json={"nodes": nodes, "edges": edges},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["ok"] is True
    assert body["data"]["valid"] is True
    assert len(body["data"]["errors"]) == 0


def test_validate_workflow_invalid_edges(client: TestClient) -> None:
    """Test workflow validation with invalid edges."""
    nodes = [
        {"id": "node1"},
    ]
    edges = [
        {"id": "edge1", "source": "node1", "target": "nonexistent"},
    ]

    res = client.post(
        "/api/model/workflow/validate",
        json={"nodes": nodes, "edges": edges},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["ok"] is True
    assert body["data"]["valid"] is False
    assert len(body["data"]["errors"]) > 0
    assert "non-existent target node" in body["data"]["errors"][0]


def test_validate_workflow_multiple_invalid_edges(client: TestClient) -> None:
    """Test workflow validation with multiple invalid edges."""
    nodes = [
        {"id": "node1"},
    ]
    edges = [
        {"id": "edge1", "source": "node1", "target": "missing1"},
        {"id": "edge2", "source": "missing2", "target": "node1"},
    ]

    res = client.post(
        "/api/model/workflow/validate",
        json={"nodes": nodes, "edges": edges},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["ok"] is True
    assert body["data"]["valid"] is False
    assert len(body["data"]["errors"]) >= 2
