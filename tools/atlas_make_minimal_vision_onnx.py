#!/usr/bin/env python3
"""Create tiny ONNX graphs without depending on the onnx Python package.

The generated models are compatibility probes for Ascend ATC. They are not
trained accuracy models.
"""

from __future__ import annotations

import argparse
import os
from pathlib import Path

import numpy as np
from google.protobuf import descriptor_pb2, descriptor_pool, message_factory


LABEL_OPTIONAL = descriptor_pb2.FieldDescriptorProto.LABEL_OPTIONAL
LABEL_REPEATED = descriptor_pb2.FieldDescriptorProto.LABEL_REPEATED
TYPE_DOUBLE = descriptor_pb2.FieldDescriptorProto.TYPE_DOUBLE
TYPE_FLOAT = descriptor_pb2.FieldDescriptorProto.TYPE_FLOAT
TYPE_INT32 = descriptor_pb2.FieldDescriptorProto.TYPE_INT32
TYPE_INT64 = descriptor_pb2.FieldDescriptorProto.TYPE_INT64
TYPE_STRING = descriptor_pb2.FieldDescriptorProto.TYPE_STRING
TYPE_BYTES = descriptor_pb2.FieldDescriptorProto.TYPE_BYTES
TYPE_MESSAGE = descriptor_pb2.FieldDescriptorProto.TYPE_MESSAGE


def _field(msg, name, number, label, field_type, type_name=None):
    f = msg.field.add()
    f.name = name
    f.number = number
    f.label = label
    f.type = field_type
    if type_name:
        f.type_name = type_name


def _build_proto_classes():
    fd = descriptor_pb2.FileDescriptorProto()
    fd.name = "minimal_onnx.proto"
    fd.package = "onnx"
    fd.syntax = "proto2"

    tensor_shape = fd.message_type.add()
    tensor_shape.name = "TensorShapeProto"
    dim = tensor_shape.nested_type.add()
    dim.name = "Dimension"
    _field(dim, "dim_value", 1, LABEL_OPTIONAL, TYPE_INT64)
    _field(tensor_shape, "dim", 1, LABEL_REPEATED, TYPE_MESSAGE, ".onnx.TensorShapeProto.Dimension")

    type_proto = fd.message_type.add()
    type_proto.name = "TypeProto"
    tensor_type = type_proto.nested_type.add()
    tensor_type.name = "Tensor"
    _field(tensor_type, "elem_type", 1, LABEL_OPTIONAL, TYPE_INT32)
    _field(tensor_type, "shape", 2, LABEL_OPTIONAL, TYPE_MESSAGE, ".onnx.TensorShapeProto")
    _field(type_proto, "tensor_type", 1, LABEL_OPTIONAL, TYPE_MESSAGE, ".onnx.TypeProto.Tensor")

    value_info = fd.message_type.add()
    value_info.name = "ValueInfoProto"
    _field(value_info, "name", 1, LABEL_OPTIONAL, TYPE_STRING)
    _field(value_info, "type", 2, LABEL_OPTIONAL, TYPE_MESSAGE, ".onnx.TypeProto")

    tensor = fd.message_type.add()
    tensor.name = "TensorProto"
    _field(tensor, "dims", 1, LABEL_REPEATED, TYPE_INT64)
    _field(tensor, "data_type", 2, LABEL_OPTIONAL, TYPE_INT32)
    _field(tensor, "float_data", 4, LABEL_REPEATED, TYPE_FLOAT)
    _field(tensor, "int32_data", 5, LABEL_REPEATED, TYPE_INT32)
    _field(tensor, "name", 8, LABEL_OPTIONAL, TYPE_STRING)
    _field(tensor, "raw_data", 9, LABEL_OPTIONAL, TYPE_BYTES)
    _field(tensor, "int64_data", 7, LABEL_REPEATED, TYPE_INT64)
    _field(tensor, "double_data", 10, LABEL_REPEATED, TYPE_DOUBLE)

    attr = fd.message_type.add()
    attr.name = "AttributeProto"
    _field(attr, "name", 1, LABEL_OPTIONAL, TYPE_STRING)
    _field(attr, "f", 2, LABEL_OPTIONAL, TYPE_FLOAT)
    _field(attr, "i", 3, LABEL_OPTIONAL, TYPE_INT64)
    _field(attr, "s", 4, LABEL_OPTIONAL, TYPE_BYTES)
    _field(attr, "t", 5, LABEL_OPTIONAL, TYPE_MESSAGE, ".onnx.TensorProto")
    _field(attr, "floats", 6, LABEL_REPEATED, TYPE_FLOAT)
    _field(attr, "ints", 7, LABEL_REPEATED, TYPE_INT64)
    _field(attr, "strings", 8, LABEL_REPEATED, TYPE_BYTES)
    _field(attr, "type", 20, LABEL_OPTIONAL, TYPE_INT32)

    node = fd.message_type.add()
    node.name = "NodeProto"
    _field(node, "input", 1, LABEL_REPEATED, TYPE_STRING)
    _field(node, "output", 2, LABEL_REPEATED, TYPE_STRING)
    _field(node, "name", 3, LABEL_OPTIONAL, TYPE_STRING)
    _field(node, "op_type", 4, LABEL_OPTIONAL, TYPE_STRING)
    _field(node, "attribute", 5, LABEL_REPEATED, TYPE_MESSAGE, ".onnx.AttributeProto")
    _field(node, "domain", 7, LABEL_OPTIONAL, TYPE_STRING)

    graph = fd.message_type.add()
    graph.name = "GraphProto"
    _field(graph, "node", 1, LABEL_REPEATED, TYPE_MESSAGE, ".onnx.NodeProto")
    _field(graph, "name", 2, LABEL_OPTIONAL, TYPE_STRING)
    _field(graph, "initializer", 5, LABEL_REPEATED, TYPE_MESSAGE, ".onnx.TensorProto")
    _field(graph, "input", 11, LABEL_REPEATED, TYPE_MESSAGE, ".onnx.ValueInfoProto")
    _field(graph, "output", 12, LABEL_REPEATED, TYPE_MESSAGE, ".onnx.ValueInfoProto")

    opset = fd.message_type.add()
    opset.name = "OperatorSetIdProto"
    _field(opset, "domain", 1, LABEL_OPTIONAL, TYPE_STRING)
    _field(opset, "version", 2, LABEL_OPTIONAL, TYPE_INT64)

    model = fd.message_type.add()
    model.name = "ModelProto"
    _field(model, "ir_version", 1, LABEL_OPTIONAL, TYPE_INT64)
    _field(model, "producer_name", 2, LABEL_OPTIONAL, TYPE_STRING)
    _field(model, "graph", 7, LABEL_OPTIONAL, TYPE_MESSAGE, ".onnx.GraphProto")
    _field(model, "opset_import", 8, LABEL_REPEATED, TYPE_MESSAGE, ".onnx.OperatorSetIdProto")

    pool = descriptor_pool.DescriptorPool()
    pool.Add(fd)

    def cls(name):
        desc = pool.FindMessageTypeByName(f"onnx.{name}")
        if hasattr(message_factory, "GetMessageClass"):
            return message_factory.GetMessageClass(desc)
        return message_factory.MessageFactory(pool).GetPrototype(desc)

    return {name: cls(name) for name in [
        "ModelProto",
        "ValueInfoProto",
        "TensorProto",
        "NodeProto",
        "AttributeProto",
    ]}


CLASSES = _build_proto_classes()
FLOAT = 1
ATTR_INT = 2
ATTR_INTS = 7


def value_info(name: str, shape: list[int]):
    vi = CLASSES["ValueInfoProto"]()
    vi.name = name
    vi.type.tensor_type.elem_type = FLOAT
    for value in shape:
        vi.type.tensor_type.shape.dim.add().dim_value = int(value)
    return vi


def tensor(name: str, array: np.ndarray):
    tp = CLASSES["TensorProto"]()
    arr = np.asarray(array, dtype=np.float32)
    tp.name = name
    tp.dims.extend(arr.shape)
    tp.data_type = FLOAT
    tp.raw_data = arr.tobytes()
    return tp


def node(op_type: str, inputs: list[str], outputs: list[str], name: str, attrs: dict[str, int | list[int]] | None = None):
    n = CLASSES["NodeProto"]()
    n.op_type = op_type
    n.name = name
    n.input.extend(inputs)
    n.output.extend(outputs)
    for key, val in (attrs or {}).items():
        a = n.attribute.add()
        a.name = key
        if isinstance(val, list):
            a.ints.extend(int(item) for item in val)
            a.type = ATTR_INTS
        else:
            a.i = int(val)
            a.type = ATTR_INT
    return n


def conv_attrs() -> dict[str, list[int]]:
    return {
        "kernel_shape": [1, 1],
        "pads": [0, 0, 0, 0],
        "strides": [1, 1],
        "dilations": [1, 1],
    }


def make_model(kind: str):
    model = CLASSES["ModelProto"]()
    model.ir_version = 7
    model.producer_name = "wave-minimal-ascend-poc"
    model.opset_import.add().version = 11
    model.graph.name = f"{kind}_compatibility_probe"

    rng = np.random.default_rng(20260709)

    if kind == "unet":
        model.graph.input.extend([value_info("image", [1, 1, 96, 96])])
        model.graph.output.extend([value_info("mask", [1, 1, 96, 96])])
        model.graph.node.extend([
            node("Sigmoid", ["image"], ["mask"], "unet_mask_probe"),
        ])
    elif kind == "siamfcpp":
        model.graph.input.extend([
            value_info("template", [1, 1, 96, 96]),
            value_info("search", [1, 1, 96, 96]),
        ])
        model.graph.output.extend([value_info("score", [1, 1, 96, 96])])
        model.graph.node.extend([
            node("Sub", ["search", "template"], ["delta"], "siam_delta_probe"),
            node("Sigmoid", ["delta"], ["score"], "siam_score_probe"),
        ])
    else:
        raise ValueError(f"unknown model kind: {kind}")

    return model


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--out-dir", default=".")
    args = parser.parse_args()

    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    for kind in ["unet", "siamfcpp"]:
        path = out_dir / f"{kind}_minimal.onnx"
        path.write_bytes(make_model(kind).SerializeToString())
        print(path)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
