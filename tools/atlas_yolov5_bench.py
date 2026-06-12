import os
import sys
import time

sys.path.append("/usr/local/Ascend/thirdpart/aarch64/acllite")

import numpy as np
from acllite_model import AclLiteModel
from acllite_resource import AclLiteResource


MODEL = "/root/wave_yolov5_poc/models/yolov5n.om"


def main():
    loops = int(os.environ.get("BENCH_LOOPS", "50"))
    warmup = int(os.environ.get("BENCH_WARMUP", "5"))

    resource = AclLiteResource()
    resource.init()
    model = AclLiteModel(MODEL)

    # The OM was converted with force_fp16, so the model input is FP16 NCHW.
    sample = np.random.random((1, 3, 640, 640)).astype(np.float16)

    for _ in range(warmup):
        output = model.execute([sample])

    output = model.execute([sample])
    print("output_count", len(output))
    for i, arr in enumerate(output):
        print("output", i, arr.shape, arr.dtype, "min", float(arr.min()), "max", float(arr.max()))

    start = time.perf_counter()
    for _ in range(loops):
        model.execute([sample])
    elapsed = time.perf_counter() - start

    print("loops", loops)
    print("elapsed_sec", elapsed)
    print("avg_ms", elapsed * 1000.0 / loops)
    print("fps", loops / elapsed)

    model.destroy()
    del resource


if __name__ == "__main__":
    main()
