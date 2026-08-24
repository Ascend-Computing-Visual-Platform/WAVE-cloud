from __future__ import annotations

from typing import Any

from fastapi import APIRouter
from pydantic import BaseModel, Field

router = APIRouter()


class DslTranslateBody(BaseModel):
    version: int = 1
    nodes: list[dict[str, Any]] = Field(default_factory=list)
    edges: list[dict[str, Any]] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# DSL → PyTorch 代码生成
# ---------------------------------------------------------------------------

_LAYER_MAP: dict[str, tuple[str, str]] = {
    "Conv2d": (
        "nn.Conv2d",
        "in_channels={in_c}, out_channels={out_c}, kernel_size={ks}, padding={pad}",
    ),
    "MaxPool2d": ("nn.MaxPool2d", "kernel_size={ks}, stride={ks}"),
    "AvgPool2d": ("nn.AdaptiveAvgPool2d", "({ks})"),
    "BatchNorm2d": ("nn.BatchNorm2d", "num_features={out_c}"),
    "ReLU": ("nn.ReLU", ""),
    "LeakyReLU": ("nn.LeakyReLU", "negative_slope=0.1"),
    "Sigmoid": ("nn.Sigmoid", ""),
    "Tanh": ("nn.Tanh", ""),
    "GELU": ("nn.GELU", ""),
    "Dropout": ("nn.Dropout", "p={p}"),
    "Linear": ("nn.Linear", "in_features={in_c}, out_features={out_c}"),
    "Upsample": ("nn.Upsample", "scale_factor=2, mode='nearest'"),
    "Flatten": ("nn.Flatten", ""),
}


def _get_node_params(node: dict) -> dict[str, Any]:
    """从节点 data 中提取参数。"""
    data = node.get("data") or node.get("params") or {}
    return {
        "in_c": data.get("in_channels") or data.get("in_c", 64),
        "out_c": data.get("out_channels") or data.get("out_c", 64),
        "ks": data.get("kernel_size") or data.get("ks", 3),
        "pad": data.get("padding") or data.get("pad", 1),
        "p": data.get("dropout") or data.get("p", 0.5),
        "n": data.get("name", ""),
    }


def _generate_layer_code(node: dict, params: dict) -> str:
    """为单个节点生成 PyTorch 层代码。"""
    node_type = (node.get("type") or node.get("node_type") or "").strip()
    layer_info = _LAYER_MAP.get(node_type)

    if not layer_info:
        # 未知类型 → 尝试作为自定义层处理
        return f"        # {node_type}: unsupported, stub"

    cls_name, args_template = layer_info
    if args_template:
        try:
            args_str = args_template.format(**params)
        except KeyError:
            args_str = f"64, 64, 3, 1  # auto-filled for {node_type}"
    else:
        args_str = ""

    if args_str:
        code = f"        {cls_name}({args_str}),"
    else:
        code = f"        {cls_name}(),"

    return code


def _topo_sort(nodes: list[dict], edges: list[dict]) -> list[dict]:
    """拓扑排序节点（Kahn 算法）。"""
    node_ids = {n.get("id"): n for n in nodes}
    in_degree: dict[str, int] = {n.get("id"): 0 for n in nodes}
    adj: dict[str, list[str]] = {n.get("id"): [] for n in nodes}

    for e in edges:
        src = e.get("source")
        tgt = e.get("target")
        if src in in_degree and tgt in in_degree:
            adj.setdefault(src, []).append(tgt)
            in_degree[tgt] = in_degree.get(tgt, 0) + 1

    queue = [nid for nid, deg in in_degree.items() if deg == 0]
    sorted_nodes: list[dict] = []

    while queue:
        nid = queue.pop(0)
        node = node_ids.get(nid)
        if node:
            sorted_nodes.append(node)
        for neighbor in adj.get(nid, []):
            in_degree[neighbor] -= 1
            if in_degree[neighbor] == 0:
                queue.append(neighbor)

    # 处理剩余的环
    for n in nodes:
        if n not in sorted_nodes:
            sorted_nodes.append(n)

    return sorted_nodes


@router.post("/dsl/translate")
def translate_dsl(body: DslTranslateBody) -> dict:
    """将画布 DSL (节点+边) 翻译为可运行的 PyTorch 代码。

    支持的节点类型: Conv2d, MaxPool2d, AvgPool2d, BatchNorm2d,
                     ReLU, LeakyReLU, Sigmoid, Tanh, GELU,
                     Dropout, Linear, Upsample, Flatten
    """
    if not body.nodes:
        return {
            "ok": True,
            "data": {
                "preview": "# empty graph\npass\n",
                "commit_hint": "empty",
            },
        }

    sorted_nodes = _topo_sort(body.nodes, body.edges)
    input_node = None
    layer_nodes = []

    for node in sorted_nodes:
        node_type = (node.get("type") or node.get("node_type") or "").strip()
        if node_type.lower() in ("input", "imageinput", "data"):
            input_node = node
        else:
            layer_nodes.append(node)

    if not layer_nodes:
        return {
            "ok": True,
            "data": {
                "preview": "# no layers defined\nimport torch.nn as nn\n\nclass Net(nn.Module):\n    pass\n",
                "commit_hint": "no_layers",
            },
        }

    # 生成 imports
    imports = [
        "import torch",
        "import torch.nn as nn",
        "import torch.nn.functional as F",
    ]
    used_modules: set[str] = set()
    layer_lines: list[str] = []

    for i, node in enumerate(layer_nodes):
        params = _get_node_params(node)
        code = _generate_layer_code(node, params)
        layer_lines.append(code)

        node_type = (node.get("type") or node.get("node_type") or "").strip()
        info = _LAYER_MAP.get(node_type)
        if info:
            used_modules.add(info[0])

    # 输入通道推断
    input_channels = 3
    if input_node:
        input_data = input_node.get("data") or input_node.get("params") or {}
        input_channels = input_data.get("channels") or input_data.get("in_c", 3)

    # 组装完整代码
    code_lines = imports + [""]
    code_lines.append("")
    code_lines.append(
        f"# Generated by WAVE DSL Translator — {len(layer_nodes)} layers, "
        f"input_channels={input_channels}"
    )
    code_lines.append("class Net(nn.Module):")
    code_lines.append("    def __init__(self):")
    code_lines.append("        super().__init__()")
    code_lines.append("        self.layers = nn.Sequential(")

    for line in layer_lines:
        code_lines.append(f"    {line}")

    code_lines.append("        )")
    code_lines.append("")
    code_lines.append("    def forward(self, x):")
    code_lines.append("        return self.layers(x)")
    code_lines.append("")
    code_lines.append("")
    code_lines.append("# 使用示例:")
    code_lines.append("# model = Net()")
    code_lines.append(f"# dummy = torch.randn(1, {input_channels}, 224, 224)")
    code_lines.append("# output = model(dummy)")
    code_lines.append("# print(f'Output shape: {output.shape}')")

    preview = "\n".join(code_lines)

    return {
        "ok": True,
        "data": {
            "preview": preview,
            "commit_hint": f"generated_{len(layer_nodes)}_layers",
        },
    }


class WorkflowValidateBody(BaseModel):
    """Comfy-like workflow JSON (minimal)."""

    nodes: list[dict[str, Any]] = Field(default_factory=list)
    edges: list[dict[str, Any]] = Field(default_factory=list)


@router.post("/workflow/validate")
def validate_workflow(body: WorkflowValidateBody) -> dict:
    errors: list[str] = []
    warnings: list[str] = []
    node_ids = {n.get("id") for n in body.nodes if n.get("id")}

    # 检查孤立节点
    all_referenced: set[str] = set()
    for e in body.edges:
        src = e.get("source")
        tgt = e.get("target")
        if src:
            all_referenced.add(src)
        if tgt:
            all_referenced.add(tgt)
        if src and src not in node_ids:
            errors.append(
                f"edge {e.get('id')} references non-existent source node {src}"
            )
        if tgt and tgt not in node_ids:
            errors.append(
                f"edge {e.get('id')} references non-existent target node {tgt}"
            )

    # 没有边但有多个节点
    if len(body.nodes) > 1 and not body.edges:
        warnings.append("多个节点没有连接边，图可能无法正常执行")

    # 检查未知节点类型
    known_types = set(_LAYER_MAP.keys()) | {"input", "imageinput", "data", "output"}
    for n in body.nodes:
        node_type = (n.get("type") or n.get("node_type") or "").strip()
        if node_type and node_type not in known_types:
            warnings.append(f"未知节点类型: {node_type} (将作为 stub 处理)")

    ok = len(errors) == 0
    return {
        "ok": True,
        "data": {
            "valid": ok,
            "errors": errors,
            "warnings": warnings,
            "node_count": len(body.nodes),
            "edge_count": len(body.edges),
        },
    }
