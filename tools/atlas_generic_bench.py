import os
import sys
import time

sys.path.append("/usr/local/Ascend/thirdpart/aarch64/acllite")

import acl
import numpy as np
from acllite_model import AclLiteModel
from acllite_resource import AclLiteResource


def parse_shapes(value):
    shapes = []
    for item in value.split(";"):
        item = item.strip()
        if not item:
            continue
        shapes.append(tuple(int(x) for x in item.split(",")))
    return shapes


def main():
    model_path = os.environ["MODEL_PATH"]
    loops = int(os.environ.get("BENCH_LOOPS", "50"))
    warmup = int(os.environ.get("BENCH_WARMUP", "5"))
    dtype_name = os.environ.get("INPUT_DTYPE", "float16")
    shapes = parse_shapes(os.environ.get("INPUT_SHAPES", ""))
    dtype = getattr(np, dtype_name)

    resource = AclLiteResource()
    resource.init()
    model = AclLiteModel(model_path)

    input_num = acl.mdl.get_num_inputs(model._model_desc)
    output_num = acl.mdl.get_num_outputs(model._model_desc)
    print("model_path", model_path)
    print("input_num", input_num)
    for i in range(input_num):
        print("input", i, "size", acl.mdl.get_input_size_by_index(model._model_desc, i))
    print("output_num", output_num)
    for i in range(output_num):
        print("output", i, "size", acl.mdl.get_output_size_by_index(model._model_desc, i))

    samples = []
    for i in range(input_num):
        if i < len(shapes):
            arr = np.random.random(shapes[i]).astype(dtype)
        else:
            byte_size = acl.mdl.get_input_size_by_index(model._model_desc, i)
            item_count = byte_size // np.dtype(dtype).itemsize
            arr = np.random.random((item_count,)).astype(dtype)
        samples.append(arr)

    for _ in range(warmup):
        model.execute(samples)

    output = model.execute(samples)
    print("output_count", len(output))
    for i, arr in enumerate(output):
        print("output", i, arr.shape, arr.dtype, "min", float(arr.min()), "max", float(arr.max()))

    start = time.perf_counter()
    for _ in range(loops):
        model.execute(samples)
    elapsed = time.perf_counter() - start
    print("loops", loops)
    print("elapsed_sec", elapsed)
    print("avg_ms", elapsed * 1000.0 / loops)
    print("fps", loops / elapsed)

    model.destroy()
    del resource


if __name__ == "__main__":
    main()
