from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.services.workflow_assistant import (
    WorkflowDraftError,
    build_workflow_assistant_reply,
    validate_workflow_draft,
)


def test_dwell_scenario_asks_only_architecture_changing_input_question() -> None:
    result = build_workflow_assistant_reply("帮我统计停车区域内车辆停留时长")

    assert "updatedWorkflow" not in result
    assert result["interaction"]["type"] == "choice"
    assert result["interaction"]["context"]["field"] == "input_mode"
    assert [option["label"] for option in result["interaction"]["options"]] == [
        "实时摄像头",
        "视频文件",
        "静态图片",
    ]
    assert result["interaction"]["options"][0]["recommended"] is True


def test_choice_answer_builds_valid_positioned_dwell_dag() -> None:
    question = build_workflow_assistant_reply("统计车辆停留时长")
    history = [
        {"role": "user", "content": "统计车辆停留时长"},
        {
            "role": "assistant",
            "content": question["reply"],
            "interaction": question["interaction"],
        },
    ]

    result = build_workflow_assistant_reply("视频文件", history=history)
    spec = result["updatedWorkflow"]
    names = {step["name"] for step in spec["steps"]}

    assert {
        "video_input",
        "detect_vehicles",
        "track_vehicles",
        "time_in_zone",
        "draw_parking_zone",
        "draw_vehicle_boxes",
        "draw_vehicle_labels",
        "draw_vehicle_traces",
    }.issubset(names)
    assert spec["metadata"]["draft"] is True
    assert spec["metadata"]["scenario"] == "dwell"
    assert len(spec["_positions"]["steps"]) == len(spec["steps"])
    branch_indices = [
        index
        for index, step in enumerate(spec["steps"])
        if step["name"].startswith("draw_")
    ]
    assert (
        len({spec["_positions"]["steps"][index]["y"] for index in branch_indices}) == 1
    )
    assert all(
        step["inputs"].get("generated_code_execution") is False
        for step in spec["steps"]
        if step["type"] == "custom/python_block@v1"
    )


def test_static_image_does_not_claim_dwell_time() -> None:
    result = build_workflow_assistant_reply("用静态图片统计停车区域车辆停留时长")
    spec = result["updatedWorkflow"]

    assert "静态图片没有时序信息" in result["reply"]
    assert "track_vehicles" not in {step["name"] for step in spec["steps"]}
    assert {output["name"] for output in spec["outputs"]} >= {"occupancy"}


def test_generic_workflow_request_asks_for_task_type() -> None:
    result = build_workflow_assistant_reply("帮我创建一个工作流")

    assert result["interaction"]["context"]["field"] == "task_type"
    assert result["interaction"]["options"][0]["value"] == "detection"


def test_validator_rejects_invented_block_and_strips_generated_code() -> None:
    with pytest.raises(WorkflowDraftError, match="未注册"):
        validate_workflow_draft(
            {
                "steps": [
                    {"type": "invented/shell@v1", "name": "unsafe", "inputs": {}}
                ],
                "outputs": [],
            }
        )

    clean = validate_workflow_draft(
        {
            "steps": [
                {
                    "type": "custom/python_block@v1",
                    "name": "custom",
                    "inputs": {"code": "import os", "script": "danger()"},
                }
            ],
            "outputs": [],
        }
    )
    assert "code" not in clean["steps"][0]["inputs"]
    assert "script" not in clean["steps"][0]["inputs"]
    assert clean["steps"][0]["inputs"]["generated_code_execution"] is False


def test_workflow_chat_api_returns_choice_then_full_draft(
    client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    first = client.post(
        "/api/workflows/chat",
        headers=auth_headers,
        json={
            "message": "帮我做停车区域车辆停留时长工作流",
            "workflow": {"version": "1.0", "inputs": [], "steps": [], "outputs": []},
        },
    )
    assert first.status_code == 200, first.text
    first_data = first.json()["data"]
    assert first_data["interaction"]["type"] == "choice"

    second = client.post(
        "/api/workflows/chat",
        headers=auth_headers,
        json={
            "message": "视频文件",
            "workflow": {"version": "1.0", "inputs": [], "steps": [], "outputs": []},
            "history": [
                {
                    "role": "assistant",
                    "content": first_data["reply"],
                    "interaction": first_data["interaction"],
                }
            ],
        },
    )
    assert second.status_code == 200, second.text
    spec = second.json()["data"]["updatedWorkflow"]
    assert len(spec["steps"]) >= 8
    assert spec["metadata"]["draft"] is True
