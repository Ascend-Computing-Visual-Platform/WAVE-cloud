from __future__ import annotations

import io

import onnx
from onnx import TensorProto, helper
from PIL import Image

from app.db_models import ModelFile
from app.services.model_deployment import clear_model_cache, run_inference
from app.storage_local import local_path_for_key


def _brightness_model(path: str) -> None:
    input_info = helper.make_tensor_value_info(
        "images", TensorProto.FLOAT, [1, 3, 8, 8]
    )
    output_info = helper.make_tensor_value_info("scores", TensorProto.FLOAT, [1, 2])
    shape = helper.make_tensor("shape", TensorProto.INT64, [2], [1, 1])
    one = helper.make_tensor("one", TensorProto.FLOAT, [1, 1], [1.0])
    nodes = [
        helper.make_node(
            "ReduceMean", ["images"], ["mean_raw"], axes=[1, 2, 3], keepdims=1
        ),
        helper.make_node("Reshape", ["mean_raw", "shape"], ["mean"]),
        helper.make_node("Sub", ["one", "mean"], ["dark"]),
        helper.make_node("Concat", ["mean", "dark"], ["scores"], axis=1),
    ]
    graph = helper.make_graph(
        nodes,
        "brightness-classifier",
        [input_info],
        [output_info],
        [shape, one],
    )
    model = helper.make_model(
        graph,
        producer_name="wave-tests",
        opset_imports=[helper.make_opsetid("", 13)],
    )
    model.ir_version = 10
    metadata = model.metadata_props.add()
    metadata.key = "names"
    metadata.value = '{"0": "bright", "1": "dark"}'
    onnx.checker.check_model(model)
    onnx.save(model, path)


def _png(color: tuple[int, int, int]) -> bytes:
    buffer = io.BytesIO()
    Image.new("RGB", (12, 10), color).save(buffer, format="PNG")
    return buffer.getvalue()


def test_onnx_runtime_returns_image_dependent_result() -> None:
    storage_key = "models/runtime/brightness.onnx"
    path = local_path_for_key(storage_key)
    path.parent.mkdir(parents=True, exist_ok=True)
    _brightness_model(str(path))
    model = ModelFile(
        id="runtime-brightness",
        owner_id=1,
        filename="brightness.onnx",
        storage_key=storage_key,
        size_bytes=path.stat().st_size,
    )
    clear_model_cache(model.id)
    bright = run_inference(model, _png((255, 255, 255)), 0.25)
    dark = run_inference(model, _png((0, 0, 0)), 0.25)
    assert bright.predictions[0]["class_name"] == "bright"
    assert bright.predictions[0]["confidence"] > 0.9
    assert dark.predictions[0]["class_name"] == "dark"
    assert dark.predictions[0]["confidence"] > 0.9
    assert bright.runtime == "onnxruntime-cpu"
