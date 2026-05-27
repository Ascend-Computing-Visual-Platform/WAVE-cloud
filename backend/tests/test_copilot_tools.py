from __future__ import annotations

from sqlalchemy.orm import Session

from app.copilot.tools.registry import get_tool, needs_approval
from app.copilot.tools.scripts import list_script_names, run_script
from app.services import copilot_tools
from app.services.pipeline_config import DslDocument, DslNode


def test_tool_registry_high_risk() -> None:
    spec = get_tool("start_job")
    assert spec is not None
    assert spec.risk == "high"
    assert needs_approval("start_job", force=True)


def test_list_script_names() -> None:
    names = list_script_names()
    assert "echo_plan" in names


def test_run_echo_plan_script() -> None:
    out = run_script("echo_plan", {"message": "hi", "config": {"a": 1}})
    assert "pipeline_keys" in out or "message" in out


def test_validate_workflow() -> None:
    dsl = DslDocument(
        nodes=[DslNode(id="a", type="Input", params={})],
        edges=[],
    )
    result = copilot_tools.validate_workflow(dsl)
    assert result["valid"] is True


def test_create_dataset(db: Session, auth_headers: dict) -> None:
    from app.db_models import User as UserModel

    user = db.query(UserModel).filter(UserModel.username == "testuser").one()
    ds = copilot_tools.create_dataset(db, user, "Copilot DS")
    assert ds["name"] == "Copilot DS"
