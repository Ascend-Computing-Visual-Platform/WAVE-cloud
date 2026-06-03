import os
import sys
import time

sys.path.append("/usr/local/Ascend/thirdpart/aarch64/acllite")

import numpy as np
from PIL import Image, ImageDraw
from acllite_model import AclLiteModel
from acllite_resource import AclLiteResource


MODEL = "/root/wave_yolo26_poc/models/yolo26n.om"
IMAGE = "/root/wave_yolo26_poc/images/bus.jpg"
OUT = "/root/wave_yolo26_poc/results/bus_detect.jpg"

NAMES = [
    "person", "bicycle", "car", "motorcycle", "airplane", "bus", "train", "truck", "boat", "traffic light",
    "fire hydrant", "stop sign", "parking meter", "bench", "bird", "cat", "dog", "horse", "sheep", "cow",
    "elephant", "bear", "zebra", "giraffe", "backpack", "umbrella", "handbag", "tie", "suitcase", "frisbee",
    "skis", "snowboard", "sports ball", "kite", "baseball bat", "baseball glove", "skateboard", "surfboard",
    "tennis racket", "bottle", "wine glass", "cup", "fork", "knife", "spoon", "bowl", "banana", "apple",
    "sandwich", "orange", "broccoli", "carrot", "hot dog", "pizza", "donut", "cake", "chair", "couch",
    "potted plant", "bed", "dining table", "toilet", "tv", "laptop", "mouse", "remote", "keyboard",
    "cell phone", "microwave", "oven", "toaster", "sink", "refrigerator", "book", "clock", "vase",
    "scissors", "teddy bear", "hair drier", "toothbrush",
]


def letterbox(im, new_shape=(640, 640), color=(114, 114, 114)):
    w, h = im.size
    r = min(new_shape[0] / h, new_shape[1] / w)
    nw, nh = int(round(w * r)), int(round(h * r))
    resized = im.resize((nw, nh), Image.BILINEAR)
    canvas = Image.new("RGB", (new_shape[1], new_shape[0]), color)
    dw, dh = (new_shape[1] - nw) // 2, (new_shape[0] - nh) // 2
    canvas.paste(resized, (dw, dh))
    return canvas, r, dw, dh


def postprocess(out, r, dw, dh, original_size, conf_thres=0.25):
    det = np.asarray(out, dtype=np.float32).reshape(-1, 6)
    det = det[det[:, 4] >= conf_thres]
    if len(det) == 0:
        return det

    det[:, [0, 2]] = (det[:, [0, 2]] - dw) / r
    det[:, [1, 3]] = (det[:, [1, 3]] - dh) / r
    w, h = original_size
    det[:, [0, 2]] = np.clip(det[:, [0, 2]], 0, w)
    det[:, [1, 3]] = np.clip(det[:, [1, 3]], 0, h)
    return det[np.argsort(-det[:, 4])]


def main():
    resource = AclLiteResource()
    resource.init()
    model = AclLiteModel(MODEL)

    im0 = Image.open(IMAGE).convert("RGB")
    im, r, dw, dh = letterbox(im0)
    arr = np.asarray(im).astype(np.float32) / np.float32(255.0)
    arr = arr.transpose(2, 0, 1)[None]

    for _ in range(5):
        model.execute([arr])
    start = time.perf_counter()
    out = model.execute([arr])[0]
    infer_ms = (time.perf_counter() - start) * 1000.0

    det = postprocess(out, r, dw, dh, im0.size)
    print("infer_ms", infer_ms)
    print("output_shape", np.asarray(out).shape)
    print("detections", len(det))
    draw = ImageDraw.Draw(im0)
    for x1, y1, x2, y2, conf, cls in det.tolist():
        cls_i = int(cls)
        name = NAMES[cls_i] if 0 <= cls_i < len(NAMES) else str(cls_i)
        print(f"{name} {conf:.3f} [{x1:.1f}, {y1:.1f}, {x2:.1f}, {y2:.1f}]")
        draw.rectangle([x1, y1, x2, y2], outline="red", width=3)
        draw.text((x1, max(0, y1 - 12)), f"{name} {conf:.2f}", fill="red")

    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    im0.save(OUT)
    print("saved", OUT)

    model.destroy()
    del resource


if __name__ == "__main__":
    main()
