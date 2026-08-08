from __future__ import annotations

import copy
import json
from pathlib import Path

from app.schemas.task_spec import TaskSpec
from app.services.pipeline_templates.preview import build_pipeline_preview


REPO_ROOT = Path(__file__).resolve().parents[2]


def _cases() -> list[dict]:
    payload = json.loads(
        (REPO_ROOT / "demo_cases" / "cases.json").read_text(encoding="utf-8")
    )
    return payload["cases"]


def test_six_demo_cases_have_valid_training_and_deployment_contracts() -> None:
    cases = _cases()
    assert len(cases) == 6
    assert len({case["id"] for case in cases}) == 6

    for case in cases:
        spec = copy.deepcopy(case["task_spec"])
        spec["dataset"]["version_id"] = "manifest-sha256:test"
        spec["dataset"]["local_path"] = case["default_root"]
        validated = TaskSpec.model_validate(spec)
        assert validated.task_type in {"classify", "detect", "track", "segment"}
        assert case["deployment"]["input"]
        assert case["deployment"]["output"]
        assert case["acceptance"]


def test_mask_pairs_remain_mask_pairs_in_pipeline_preview() -> None:
    case = next(case for case in _cases() if case["adapter"] == "mask-pairs")
    spec = copy.deepcopy(case["task_spec"])
    spec["dataset"]["local_path"] = case["default_root"]
    preview = build_pipeline_preview(TaskSpec.model_validate(spec))
    convert = next(step for step in preview.steps if step.type == "dataset_convert")
    assert convert.inputs["target_format"] == "mask-pairs"
