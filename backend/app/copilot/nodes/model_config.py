"""Model / DSL configuration step."""

from __future__ import annotations

from typing import Any

from app.copilot.state import CopilotGraphState
from app.services import copilot_tools
from app.services.pipeline_config import DslDocument, DslEdge, DslNode


def model_config_agent_node(state: CopilotGraphState) -> dict[str, Any]:
    cfg = dict(state.get("pipeline_config") or {})
    constraints = state.get("constraints") or {}
    epochs = int(constraints.get("epochs", 10))

    dsl = DslDocument(
        nodes=[
            DslNode(id="in", type="Input", params={"channels": 3}),
            DslNode(id="c1", type="Conv2d", params={"out_channels": 16}),
            DslNode(id="relu", type="Relu", params={}),
            DslNode(id="out", type="Output", params={}),
        ],
        edges=[
            DslEdge(id="e1", source="in", target="c1"),
            DslEdge(id="e2", source="c1", target="relu"),
            DslEdge(id="e3", source="relu", target="out"),
        ],
    )
    validation = copilot_tools.validate_workflow(dsl)
    translation = copilot_tools.translate_dsl(dsl)

    cfg["dsl"] = dsl.model_dump()
    cfg["dsl_preview"] = translation.get("preview")
    train = cfg.get("train") or {}
    train.update({"epochs": epochs, "lr": 0.001, "batch_size": 32})
    cfg["train"] = train

    idx = int(state.get("step_index") or 0) + 1
    valid = validation.get("valid", False)
    return {
        "pipeline_config": cfg,
        "step_index": idx,
        "events": [
            {
                "type": "tool",
                "tool": "translate_dsl",
                "valid": valid,
                "message": f"DSL generated, valid={valid}",
            }
        ],
    }
