from __future__ import annotations

from fastapi.testclient import TestClient


def test_get_dataset_analytics_empty(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    """Test getting analytics for a newly created empty dataset."""
    # Create a dataset
    res = client.post(
        "/api/datasets/",
        headers=auth_headers,
        json={"name": "Analytics Test", "label_config": {"labels": ["cat"]}},
    )
    assert res.status_code == 200
    dataset_id = res.json()["data"]["id"]

    # Get analytics
    res = client.get(
        f"/api/datasets/{dataset_id}/analytics",
        headers=auth_headers,
    )
    assert res.status_code == 200
    body = res.json()
    assert body["ok"] is True
    data = body["data"]
    assert data["datasetId"] == dataset_id
    assert isinstance(data["generatedAt"], str)
    assert data["imageCount"] == 0
    assert data["annotationCount"] == 0
    assert data["classCount"] == 0
    assert data["classes"] == []
    assert data["sizes"] == []
    assert data["scatterPoints"] == []
    assert data["heatmap"] is None
