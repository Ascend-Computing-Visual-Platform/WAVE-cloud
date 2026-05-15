from __future__ import annotations

from typing import Any

from fastapi import APIRouter
from pydantic import BaseModel, Field

router = APIRouter()


class DslTranslateBody(BaseModel):
    version: int = 1
    nodes: list[dict[str, Any]] = Field(default_factory=list)
    edges: list[dict[str, Any]] = Field(default_factory=list)


@router.post("/dsl/translate")
def translate_dsl(body: DslTranslateBody) -> dict:
    preview = (
        "# generated stub\nimport torch\nimport torch.nn as nn\n\n"
        f"# nodes={len(body.nodes)} edges={len(body.edges)}\n"
        "class Net(nn.Module):\n    def __init__(self):\n        super().__init__()\n"
        "        self.seq = nn.Sequential(nn.Conv2d(3, 16, 3, padding=1), nn.ReLU())\n"
        "    def forward(self, x):\n        return self.seq(x)\n"
    )
    return {"ok": True, "data": {"preview": preview, "commit_hint": "stub"}}


class WorkflowValidateBody(BaseModel):
    """Comfy-like workflow JSON (minimal)."""

    nodes: list[dict[str, Any]] = Field(default_factory=list)
    edges: list[dict[str, Any]] = Field(default_factory=list)


@router.post("/workflow/validate")
def validate_workflow(body: WorkflowValidateBody) -> dict:
    errors: list[str] = []
    node_ids = {n.get("id") for n in body.nodes if n.get("id")}
    for e in body.edges:
        if e.get("source") not in node_ids or e.get("target") not in node_ids:
            errors.append(f"edge {e.get('id')} references missing node")
    ok = len(errors) == 0
    return {"ok": True, "data": {"valid": ok, "errors": errors}}
