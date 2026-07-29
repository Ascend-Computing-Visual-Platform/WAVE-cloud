"""Agent API 冒烟测试。"""


def test_agent_status_no_auth(client):
    r = client.get("/api/agent/status")
    assert r.status_code == 200
    body = r.json()
    assert body["ok"] is True
    assert body["data"]["module"] == "wave-agent"
    assert body["data"]["tools"]["total"] == 15
    assert body["data"]["tools"]["generic_executor"] == "disabled"


def test_agent_chat_requires_auth(client):
    r = client.post("/api/agent/chat", json={"message": "平台总览"})
    assert r.status_code == 401
