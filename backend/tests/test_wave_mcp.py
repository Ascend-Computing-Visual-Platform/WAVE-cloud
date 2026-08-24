from __future__ import annotations

import json

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db_models import AgentTurnTrace, Project, User, Workspace, WorkspaceMember
from app.services.agent_tokens import create_agent_token

MCP_HEADERS = {
    "Accept": "application/json, text/event-stream",
    "Content-Type": "application/json",
    "MCP-Protocol-Version": "2025-06-18",
}


def _setup(db: Session) -> tuple[str, Project]:
    user = User(username="mcp-owner", password_hash="x")
    db.add(user)
    db.flush()
    workspace = Workspace(slug="mcp-ws", display_name="MCP", owner_id=user.id)
    db.add(workspace)
    db.flush()
    db.add(WorkspaceMember(workspace_id=workspace.id, user_id=user.id, role="owner"))
    project = Project(
        workspace_id=workspace.id,
        slug="current",
        name="Current project",
        visibility="private",
        created_by=user.id,
    )
    db.add(project)
    db.commit()
    created = create_agent_token(
        db,
        user_id=user.id,
        workspace_id=workspace.id,
        label="MCP smoke",
        scopes=frozenset({"agent:read", "training:read", "deployment:read"}),
    )
    return created.plaintext, project


def _rpc(client, token: str, method: str, params: dict | None = None, rpc_id: int = 1):
    return client.post(
        "/api/v1/mcp",
        headers={**MCP_HEADERS, "Authorization": f"Bearer {token}"},
        json={
            "jsonrpc": "2.0",
            "id": rpc_id,
            "method": method,
            "params": params or {},
        },
    )


def test_mcp_requires_pat(client) -> None:
    response = client.post(
        "/api/v1/mcp",
        headers=MCP_HEADERS,
        json={
            "jsonrpc": "2.0",
            "id": 1,
            "method": "initialize",
            "params": {
                "protocolVersion": "2025-06-18",
                "capabilities": {},
                "clientInfo": {"name": "pytest", "version": "1"},
            },
        },
    )
    assert response.status_code == 401


def test_mcp_initialize_list_and_real_read_call(client, db: Session) -> None:
    token, project = _setup(db)
    initialized = _rpc(
        client,
        token,
        "initialize",
        {
            "protocolVersion": "2025-06-18",
            "capabilities": {},
            "clientInfo": {"name": "pytest", "version": "1"},
        },
    )
    assert initialized.status_code == 200, initialized.text
    assert initialized.json()["result"]["serverInfo"]["name"] == "WAVE Agent"

    listed = _rpc(client, token, "tools/list", rpc_id=2)
    assert listed.status_code == 200, listed.text
    tools = listed.json()["result"]["tools"]
    names = {tool["name"] for tool in tools}
    assert {
        "projects_list",
        "project_overview",
        "dataset_audit",
        "training_prepare",
        "workflow_create",
        "deployment_prepare",
        "proposals_get",
    }.issubset(names)
    assert "proposal_approve" not in names
    assert not any("shell" in name or "executor" in name for name in names)
    by_name = {tool["name"]: tool for tool in tools}
    assert by_name["projects_list"]["annotations"] == {
        "readOnlyHint": True,
        "destructiveHint": False,
        "idempotentHint": True,
        "openWorldHint": False,
    }
    assert by_name["training_status"]["annotations"]["readOnlyHint"] is True
    assert by_name["training_status"]["annotations"]["openWorldHint"] is True
    assert by_name["workflow_create"]["annotations"] == {
        "readOnlyHint": False,
        "destructiveHint": False,
        "idempotentHint": False,
        "openWorldHint": False,
    }
    assert by_name["training_prepare"]["annotations"]["readOnlyHint"] is False
    assert by_name["training_prepare"]["annotations"]["destructiveHint"] is False

    called = _rpc(
        client,
        token,
        "tools/call",
        {"name": "projects_get", "arguments": {"project_id": str(project.id)}},
        rpc_id=3,
    )
    assert called.status_code == 200, called.text
    result = json.loads(called.json()["result"]["content"][0]["text"])
    assert result["id"] == project.id
    assert result["name"] == "Current project"
    trace = db.execute(
        select(AgentTurnTrace).where(AgentTurnTrace.source == "mcp")
    ).scalar_one()
    assert json.loads(trace.tools_json) == ["projects_get"]
    assert json.loads(trace.result_summary_json)["id"] == project.id


def test_mcp_scope_is_enforced(client, db: Session) -> None:
    token, project = _setup(db)
    called = _rpc(
        client,
        token,
        "tools/call",
        {
            "name": "training_prepare",
            "arguments": {
                "project_id": str(project.id),
                "version_id": "missing",
                "model": "YOLO11n",
                "epochs": 1,
                "batch": 8,
                "imgsz": 640,
                "optimizer": "adamw",
                "provider": "huawei_cloud",
                "sku_id": "huawei-modelarts-v100",
            },
        },
    )
    assert called.status_code == 200
    payload = called.json()["result"]
    assert payload["isError"] is True
    assert "Token 缺少作用域" in payload["content"][0]["text"]
