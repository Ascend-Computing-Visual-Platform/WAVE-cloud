"""Scenario-aware, deterministic assistant for editable WAVE Workflow drafts.

The assistant deliberately separates three concerns:

1. Ask only for information that changes the graph architecture.
2. Build a validated DAG from registered editor blocks.
3. Label every generated workflow as a draft and surface missing configuration.

The deterministic path is the product baseline.  A future LLM path may enrich the
copy or propose a graph, but its result must pass the same validator.
"""

from __future__ import annotations

import copy
import re
from collections import defaultdict
from typing import Any

MAX_STEPS = 24
SELECTOR_RE = re.compile(r"\$(steps|inputs)\.([A-Za-z0-9_-]+)")

REGISTERED_STEP_TYPES = frozenset(
    {
        "custom/python_block@v1",
        "roboflow_core/bounding_box_visualization@v1",
        "roboflow_core/classification@v1",
        "roboflow_core/classification_label_visualization@v1",
        "roboflow_core/detections_filter@v1",
        "roboflow_core/easy_ocr@v1",
        "roboflow_core/instance_segmentation@v1",
        "roboflow_core/label_visualization@v1",
        "roboflow_core/mask_visualization@v1",
        "roboflow_core/object_detection@v1",
        "roboflow_core/polygon_zone_visualization@v1",
        "roboflow_core/trace_visualization@v1",
        "wave/accuracy_evaluation@v1",
        "wave/api_deploy@v1",
        "wave/auto_annotation@v1",
        "wave/confusion_matrix@v1",
        "wave/dataset_import@v1",
        "wave/model_export@v1",
        "wave/training_pipeline@v1",
        "wave/video_stream@v1",
        "wave/visual_analysis@v1",
    }
)

EMPTY_SPEC: dict[str, Any] = {
    "version": "1.0",
    "inputs": [{"type": "WorkflowImage", "name": "image"}],
    "steps": [],
    "outputs": [],
}

INPUT_MODE_OPTIONS = [
    {
        "label": "实时摄像头",
        "value": "live_camera",
        "description": "适合持续统计停留时长，可实时跟踪车辆。",
        "recommended": True,
    },
    {
        "label": "视频文件",
        "value": "video_file",
        "description": "适合离线验证和回放，仍可计算逐帧停留时长。",
    },
    {
        "label": "静态图片",
        "value": "static_image",
        "description": "只能统计区域占用，无法可靠计算同一车辆的停留时长。",
    },
]

TASK_OPTIONS = [
    {
        "label": "目标检测",
        "value": "detection",
        "description": "定位并统计画面中的目标。",
        "recommended": True,
    },
    {
        "label": "图像分类",
        "value": "classification",
        "description": "为整张图片判断类别或状态。",
    },
    {
        "label": "实例分割",
        "value": "segmentation",
        "description": "输出每个目标的精细轮廓。",
    },
    {
        "label": "数据到部署全流程",
        "value": "lifecycle",
        "description": "包含数据导入、训练、评估、导出和部署草稿。",
    },
]


class WorkflowDraftError(ValueError):
    """Raised when a proposed Workflow draft violates the editor protocol."""


def _contains_any(text: str, terms: tuple[str, ...]) -> bool:
    lowered = text.casefold()
    return any(term.casefold() in lowered for term in terms)


def _scenario(text: str) -> str:
    if _contains_any(
        text,
        (
            "停留",
            "逗留",
            "dwell",
            "time in zone",
            "停车",
            "驻留",
            "跟踪",
            "tracking",
        ),
    ):
        return "dwell"
    if _contains_any(text, ("分类", "classification", "合格", "缺陷", "质检")):
        return "classification"
    if _contains_any(text, ("分割", "segmentation", "轮廓", "掩膜")):
        return "segmentation"
    if _contains_any(text, ("ocr", "文字识别", "读表", "条码", "车牌")):
        return "ocr"
    if _contains_any(text, ("训练", "部署", "全流程", "端到端", "lifecycle")):
        return "lifecycle"
    if _contains_any(text, ("检测", "detect", "计数", "count", "安全帽", "人员")):
        return "detection"
    return "generic"


def _explicit_input_mode(text: str) -> str | None:
    if _contains_any(text, ("实时摄像头", "摄像头", "rtsp", "live camera", "直播流")):
        return "live_camera"
    if _contains_any(text, ("视频文件", "录像", "video file", "mp4", "视频")):
        return "video_file"
    if _contains_any(text, ("静态图片", "单张图片", "照片", "still image")):
        return "static_image"
    return None


def _latest_interaction(history: list[dict[str, Any]] | None) -> dict[str, Any] | None:
    for item in reversed(history or []):
        interaction = item.get("interaction")
        if isinstance(interaction, dict) and interaction.get("type") == "choice":
            return interaction
        if item.get("role") in {"assistant", "ai"}:
            return None
    return None


def _choice_value(message: str, interaction: dict[str, Any]) -> str | None:
    normalized = message.strip().casefold()
    for option in interaction.get("options") or []:
        if not isinstance(option, dict):
            continue
        label = str(option.get("label") or "").strip()
        value = str(option.get("value") or "").strip()
        if normalized in {label.casefold(), value.casefold()}:
            return value
    return None


def is_workflow_choice_answer(
    message: str, history: list[dict[str, Any]] | None
) -> bool:
    """Whether ``message`` answers the latest structured Workflow question."""

    interaction = _latest_interaction(history)
    return bool(interaction and _choice_value(message, interaction))


def _choice(
    *,
    interaction_id: str,
    question: str,
    options: list[dict[str, Any]],
    original_request: str,
    field: str,
    recommendation: str,
) -> dict[str, Any]:
    return {
        "reply": f"{question}\n\n建议：{recommendation}",
        "recommendations": [recommendation],
        "interaction": {
            "type": "choice",
            "id": interaction_id,
            "question": question,
            "options": copy.deepcopy(options),
            "context": {
                "original_request": original_request,
                "field": field,
            },
        },
    }


def _step(
    block_type: str,
    name: str,
    inputs: dict[str, Any],
    outputs: dict[str, Any] | None = None,
) -> dict[str, Any]:
    result: dict[str, Any] = {"type": block_type, "name": name, "inputs": inputs}
    if outputs:
        result["outputs"] = outputs
    return result


def _video_source(mode: str) -> tuple[list[dict[str, Any]], str, list[str]]:
    if mode == "static_image":
        return [], "$inputs.image", []
    source = _step(
        "wave/video_stream@v1",
        "video_input",
        {
            "source": (
                "rtsp://请在编辑器中配置"
                if mode == "live_camera"
                else "请在编辑器中选择视频文件"
            ),
            "fps": 10,
        },
        {"frame": "WorkflowImage"},
    )
    missing = ["配置 RTSP/摄像头地址"] if mode == "live_camera" else ["选择视频文件"]
    return [source], "$steps.video_input.frame", missing


def _draft_for_dwell(mode: str) -> tuple[dict[str, Any], list[str], list[str]]:
    steps, image_ref, missing = _video_source(mode)
    steps.extend(
        [
            _step(
                "roboflow_core/object_detection@v1",
                "detect_vehicles",
                {
                    "image": image_ref,
                    "model_id": "请配置车辆检测模型",
                    "confidence": 0.4,
                },
                {"predictions": "ObjectDetectionPredictions", "image": "WorkflowImage"},
            ),
            _step(
                "roboflow_core/detections_filter@v1",
                "vehicle_filter",
                {
                    "predictions": "$steps.detect_vehicles.predictions",
                    "classes": ["car", "truck", "bus", "motorcycle"],
                },
                {"predictions": "ObjectDetectionPredictions"},
            ),
        ]
    )
    if mode != "static_image":
        steps.extend(
            [
                _step(
                    "custom/python_block@v1",
                    "track_vehicles",
                    {
                        "predictions": "$steps.vehicle_filter.predictions",
                        "implementation": "CONFIGURE_REQUIRED: ByteTrack-compatible tracker",
                    },
                    {"tracks": "TrackedDetections"},
                ),
                _step(
                    "custom/python_block@v1",
                    "time_in_zone",
                    {
                        "tracks": "$steps.track_vehicles.tracks",
                        "zone_polygon": "请在参考帧上绘制停车区域",
                        "dwell_threshold_seconds": 30,
                        "implementation": "CONFIGURE_REQUIRED: stateful time-in-zone",
                    },
                    {"events": "DwellEvents", "tracks": "TrackedDetections"},
                ),
            ]
        )
        prediction_ref = "$steps.track_vehicles.tracks"
        missing.extend(
            ["选择车辆检测模型", "绘制停车区域 ROI", "配置并验证跟踪/停留时长处理器"]
        )
        scenario_note = "已按视频时序构建检测、过滤、跟踪和区域停留分支。"
    else:
        prediction_ref = "$steps.vehicle_filter.predictions"
        missing.extend(["选择车辆检测模型", "绘制停车区域 ROI"])
        scenario_note = (
            "静态图片没有时序信息，草稿改为区域占用检测，不声明车辆停留时长。"
        )

    steps.extend(
        [
            _step(
                "roboflow_core/polygon_zone_visualization@v1",
                "draw_parking_zone",
                {
                    "image": image_ref,
                    "predictions": prediction_ref,
                    "zone": "请绘制 ROI",
                },
                {"image": "WorkflowImage"},
            ),
            _step(
                "roboflow_core/bounding_box_visualization@v1",
                "draw_vehicle_boxes",
                {
                    "image": image_ref,
                    "predictions": prediction_ref,
                },
                {"image": "WorkflowImage"},
            ),
            _step(
                "roboflow_core/label_visualization@v1",
                "draw_vehicle_labels",
                {
                    "image": image_ref,
                    "predictions": prediction_ref,
                },
                {"image": "WorkflowImage"},
            ),
        ]
    )
    if mode != "static_image":
        steps.append(
            _step(
                "roboflow_core/trace_visualization@v1",
                "draw_vehicle_traces",
                {
                    "image": image_ref,
                    "predictions": prediction_ref,
                },
                {"image": "WorkflowImage"},
            )
        )
        final_image = "$steps.draw_vehicle_traces.image"
        outputs = [
            {"type": "WorkflowImage", "name": "traces", "selector": final_image},
            {
                "type": "WorkflowImage",
                "name": "parking_zone",
                "selector": "$steps.draw_parking_zone.image",
            },
            {
                "type": "WorkflowImage",
                "name": "vehicle_boxes",
                "selector": "$steps.draw_vehicle_boxes.image",
            },
            {
                "type": "WorkflowImage",
                "name": "vehicle_labels",
                "selector": "$steps.draw_vehicle_labels.image",
            },
            {
                "type": "JsonField",
                "name": "dwell_events",
                "selector": "$steps.time_in_zone.events",
            },
        ]
    else:
        outputs = [
            {
                "type": "WorkflowImage",
                "name": "parking_zone",
                "selector": "$steps.draw_parking_zone.image",
            },
            {
                "type": "WorkflowImage",
                "name": "vehicle_boxes",
                "selector": "$steps.draw_vehicle_boxes.image",
            },
            {
                "type": "WorkflowImage",
                "name": "vehicle_labels",
                "selector": "$steps.draw_vehicle_labels.image",
            },
            {
                "type": "JsonField",
                "name": "occupancy",
                "selector": "$steps.vehicle_filter.predictions",
            },
        ]
    recommendations = [
        "先用固定机位参考帧绘制 ROI，并采集白天、夜间、遮挡和拥堵样本。",
        "联调时同时观察漏检、ID 切换率、停留事件准确率和端到端延迟。",
        "阈值、采样 FPS 与停留秒数应在现场视频上校准。",
    ]
    return (
        {
            "version": "1.0",
            "inputs": [{"type": "WorkflowImage", "name": "image"}],
            "steps": steps,
            "outputs": outputs,
        },
        missing,
        [scenario_note, *recommendations],
    )


def _draft_for_simple(scenario: str) -> tuple[dict[str, Any], list[str], list[str]]:
    configs: dict[str, tuple[str, str, str, str]] = {
        "detection": (
            "roboflow_core/object_detection@v1",
            "detect_objects",
            "predictions",
            "roboflow_core/bounding_box_visualization@v1",
        ),
        "classification": (
            "roboflow_core/classification@v1",
            "classify_image",
            "predictions",
            "roboflow_core/classification_label_visualization@v1",
        ),
        "segmentation": (
            "roboflow_core/instance_segmentation@v1",
            "segment_instances",
            "predictions",
            "roboflow_core/mask_visualization@v1",
        ),
        "ocr": (
            "roboflow_core/easy_ocr@v1",
            "read_text",
            "text",
            "roboflow_core/label_visualization@v1",
        ),
    }
    model_type, model_name, output_name, visualization_type = configs[scenario]
    spec = {
        "version": "1.0",
        "inputs": [{"type": "WorkflowImage", "name": "image"}],
        "steps": [
            _step(
                model_type,
                model_name,
                {"image": "$inputs.image", "model_id": "请配置模型"},
                {output_name: "JsonField", "image": "WorkflowImage"},
            ),
            _step(
                visualization_type,
                "visualize_result",
                {
                    "image": "$inputs.image",
                    "predictions": f"$steps.{model_name}.{output_name}",
                },
                {"image": "WorkflowImage"},
            ),
        ],
        "outputs": [
            {
                "type": "WorkflowImage",
                "name": "visualization",
                "selector": "$steps.visualize_result.image",
            },
            {
                "type": "JsonField",
                "name": "result",
                "selector": f"$steps.{model_name}.{output_name}",
            },
        ],
    }
    advice = {
        "detection": "按业务代价分别校准置信度和 NMS，并用小目标、遮挡与空场景做压力测试。",
        "classification": "保留难负样本和边界样本，重点看每类召回率与混淆矩阵。",
        "segmentation": "检查细小区域、重叠目标和边缘质量，除 mAP 外同时观察 IoU。",
        "ocr": "先约束文字区域和方向，再分别测字符准确率、字段准确率与失败回退。",
    }[scenario]
    return spec, ["选择并配置模型"], [advice]


def _draft_for_lifecycle() -> tuple[dict[str, Any], list[str], list[str]]:
    spec = {
        "version": "1.0",
        "inputs": [{"type": "WorkflowImage", "name": "image"}],
        "steps": [
            _step("wave/dataset_import@v1", "import_dataset", {"dataset_id": "请配置"}),
            _step(
                "wave/training_pipeline@v1",
                "train_model",
                {"dataset": "$steps.import_dataset.dataset", "architecture": "YOLO11n"},
            ),
            _step(
                "wave/accuracy_evaluation@v1",
                "evaluate_model",
                {
                    "model": "$steps.train_model.model",
                    "dataset": "$steps.import_dataset.dataset",
                },
            ),
            _step(
                "wave/confusion_matrix@v1",
                "inspect_errors",
                {"evaluation": "$steps.evaluate_model.metrics"},
            ),
            _step(
                "wave/model_export@v1",
                "export_onnx",
                {"model": "$steps.train_model.model", "format": "onnx"},
            ),
            _step(
                "wave/api_deploy@v1",
                "prepare_api",
                {"artifact": "$steps.export_onnx.artifact", "runtime": "onnxruntime"},
            ),
        ],
        "outputs": [
            {
                "type": "JsonField",
                "name": "metrics",
                "selector": "$steps.evaluate_model.metrics",
            },
            {
                "type": "JsonField",
                "name": "deployment_plan",
                "selector": "$steps.prepare_api.plan",
            },
        ],
    }
    return (
        spec,
        [
            "选择数据集",
            "确认训练参数与算力",
            "验证 ONNX 兼容性",
            "审批真实训练/部署动作",
        ],
        ["先冻结可复现的数据版本和验收指标；训练、部署仍需经过 WAVE 服务端审批。"],
    )


def _references(value: Any) -> set[tuple[str, str]]:
    refs: set[tuple[str, str]] = set()
    if isinstance(value, str):
        refs.update(
            (match.group(1), match.group(2)) for match in SELECTOR_RE.finditer(value)
        )
    elif isinstance(value, dict):
        for child in value.values():
            refs.update(_references(child))
    elif isinstance(value, list):
        for child in value:
            refs.update(_references(child))
    return refs


def _layout(spec: dict[str, Any]) -> dict[str, Any]:
    steps = spec["steps"]
    names = [step["name"] for step in steps]
    name_set = set(names)
    dependencies: dict[str, set[str]] = {}
    children: dict[str, set[str]] = defaultdict(set)
    ranks: dict[str, int] = {}
    for step in steps:
        deps = {
            name
            for kind, name in _references(step.get("inputs"))
            if kind == "steps" and name in name_set
        }
        dependencies[step["name"]] = deps
        for dep in deps:
            children[dep].add(step["name"])
    unresolved = set(names)
    while unresolved:
        progressed = False
        for name in list(unresolved):
            if all(dep in ranks for dep in dependencies[name]):
                ranks[name] = (
                    max((ranks[dep] for dep in dependencies[name]), default=-1) + 1
                )
                unresolved.remove(name)
                progressed = True
        if not progressed:
            for name in unresolved:
                ranks[name] = 0
            break

    by_rank: dict[int, list[str]] = defaultdict(list)
    for name in names:
        by_rank[ranks[name]].append(name)
    index_by_name = {name: index for index, name in enumerate(names)}
    positions: dict[int, dict[str, int]] = {}
    for rank, rank_names in by_rank.items():
        gap = 300
        start = -((len(rank_names) - 1) * gap) // 2
        for offset, name in enumerate(rank_names):
            positions[index_by_name[name]] = {
                "x": start + offset * gap,
                "y": rank * 210,
            }
    max_rank = max(by_rank, default=0)
    return {
        "$inputs": {"x": 0, "y": -230},
        "$outputs": {"x": 0, "y": (max_rank + 1) * 210},
        "steps": positions,
    }


def validate_workflow_draft(spec: dict[str, Any]) -> dict[str, Any]:
    """Return a sanitized, editor-safe Workflow draft."""

    if not isinstance(spec, dict):
        raise WorkflowDraftError("工作流草稿必须是对象。")
    steps = spec.get("steps")
    if not isinstance(steps, list) or len(steps) > MAX_STEPS:
        raise WorkflowDraftError(f"工作流步骤必须是列表且不超过 {MAX_STEPS} 个。")
    names: set[str] = set()
    clean_steps: list[dict[str, Any]] = []
    for raw in steps:
        if not isinstance(raw, dict):
            raise WorkflowDraftError("工作流步骤格式无效。")
        block_type = str(raw.get("type") or "")
        name = str(raw.get("name") or "").strip()
        if block_type not in REGISTERED_STEP_TYPES:
            raise WorkflowDraftError(f"编辑器未注册步骤类型：{block_type}")
        if not name or name in names or not re.fullmatch(r"[A-Za-z0-9_-]+", name):
            raise WorkflowDraftError(f"步骤名称无效或重复：{name or '<empty>'}")
        inputs = raw.get("inputs") or {}
        if not isinstance(inputs, dict):
            raise WorkflowDraftError(f"步骤 {name} 的 inputs 必须是对象。")
        if block_type == "custom/python_block@v1":
            inputs = copy.deepcopy(inputs)
            inputs.pop("code", None)
            inputs.pop("script", None)
            inputs["generated_code_execution"] = False
        step = _step(block_type, name, inputs)
        if isinstance(raw.get("outputs"), dict):
            step["outputs"] = copy.deepcopy(raw["outputs"])
        names.add(name)
        clean_steps.append(step)

    for step in clean_steps:
        unknown = {
            name
            for kind, name in _references(step.get("inputs"))
            if kind == "steps" and name not in names
        }
        if unknown:
            raise WorkflowDraftError(
                f"步骤 {step['name']} 引用了不存在的步骤：{', '.join(sorted(unknown))}"
            )
    outputs = spec.get("outputs") or []
    if not isinstance(outputs, list):
        raise WorkflowDraftError("工作流 outputs 必须是列表。")
    clean = {
        "version": "1.0",
        "inputs": copy.deepcopy(spec.get("inputs") or EMPTY_SPEC["inputs"]),
        "steps": clean_steps,
        "outputs": copy.deepcopy(outputs),
    }
    clean["_positions"] = _layout(clean)
    return clean


def build_workflow_assistant_reply(
    message: str,
    current_workflow: dict[str, Any] | None = None,
    *,
    history: list[dict[str, Any]] | None = None,
    capabilities: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Ask a key question or return a validated, scenario-specific DAG draft."""

    clean_message = message.strip()
    interaction = _latest_interaction(history)
    original_request = clean_message
    selected_value: str | None = None
    selected_field: str | None = None
    if interaction:
        selected_value = _choice_value(clean_message, interaction)
        context = interaction.get("context") or {}
        if selected_value and isinstance(context, dict):
            original_request = str(context.get("original_request") or clean_message)
            selected_field = str(context.get("field") or "")

    scenario = _scenario(original_request)
    input_mode = _explicit_input_mode(original_request)
    if selected_field == "input_mode":
        input_mode = selected_value
    if selected_field == "task_type" and selected_value:
        scenario = selected_value

    if scenario == "dwell" and input_mode is None:
        return _choice(
            interaction_id="workflow-input-mode",
            question="你希望分析哪种输入？这个选择会决定是否加入逐帧跟踪和停留计时。",
            options=INPUT_MODE_OPTIONS,
            original_request=original_request,
            field="input_mode",
            recommendation="停留时长需要时序信息，优先选择实时摄像头或视频文件。",
        )
    if scenario == "generic":
        return _choice(
            interaction_id="workflow-task-type",
            question="你想先构建哪类视觉任务？",
            options=TASK_OPTIONS,
            original_request=original_request,
            field="task_type",
            recommendation="如果目标是先验证端到端链路，建议从目标检测开始。",
        )

    if scenario == "dwell":
        spec, missing, recommendations = _draft_for_dwell(input_mode or "video_file")
    elif scenario == "lifecycle":
        spec, missing, recommendations = _draft_for_lifecycle()
    else:
        spec, missing, recommendations = _draft_for_simple(scenario)
    validated = validate_workflow_draft(spec)
    metadata = {
        "generated_by": "wave-agent",
        "draft": True,
        "scenario": scenario,
        "original_request": original_request,
        "required_configuration": missing,
        "capability_boundary": (
            "画布草稿已生成；带 CONFIGURE_REQUIRED 的处理器、模型、数据源和 "
            "真实训练/部署动作仍需用户配置或审批。"
        ),
    }
    if capabilities:
        metadata["capability_context"] = copy.deepcopy(capabilities)
    validated["metadata"] = metadata
    reply = (
        f"已生成“{scenario}”场景的可编辑工作流草稿，共 "
        f"{len(validated['steps'])} 个步骤。\n\n"
        + "\n".join(f"- {item}" for item in recommendations)
        + "\n\n仍需配置："
        + "；".join(missing)
        + "。"
    )
    return {
        "reply": reply,
        "recommendations": recommendations,
        "updatedWorkflow": validated,
    }
