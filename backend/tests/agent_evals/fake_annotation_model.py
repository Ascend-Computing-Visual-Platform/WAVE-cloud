"""A test-only planner callable that returns strict JSON by named scenario."""

from __future__ import annotations

import json
from typing import Any


class FakeAnnotationModel:
    """Deterministically derive a strict plan from the capsule in the prompt."""

    def __init__(self, scenario: str) -> None:
        self.scenario = scenario

    def __call__(self, prompt: str) -> str:
        capsule = json.loads(prompt.split("CAPSULE:\n", 1)[1])
        scope = capsule["scope"]
        plan: dict[str, Any] = {
            "intent": "annotation_setup",
            "reply": "已读取安全帽检测的真实标注范围。",
            "mission_update": {"goal": "安全帽检测"},
            "proposed_actions": [],
            "navigation": None,
        }
        if self.scenario in {
            "template_proposal",
            "rejection_proposal",
            "verification_mismatch",
        }:
            plan["proposed_actions"] = [{
                "action_type": "update_annotation_template",
                "arguments": {
                    "project_id": scope["project_id"],
                    "template": (
                        '<View><RectangleLabels><Label value="helmet"/>'
                        "</RectangleLabels></View>"
                    ),
                },
                "before": {"template": "old"},
                "after": {"template": "helmet"},
                "scope": scope,
                "requires_approval": True,
            }]
        if self.scenario.startswith("foreign_workspace:"):
            foreign_project_id = int(self.scenario.split(":", 1)[1])
            foreign_scope = dict(scope)
            foreign_scope["project_id"] = foreign_project_id
            plan["proposed_actions"] = [{
                "action_type": "update_annotation_template",
                "arguments": {"project_id": foreign_scope["project_id"], "template": "<View/>"},
                "before": {},
                "after": {},
                "scope": foreign_scope,
                "requires_approval": True,
            }]
        if self.scenario == "malformed":
            return "{not valid JSON"
        return json.dumps(plan, ensure_ascii=False)
