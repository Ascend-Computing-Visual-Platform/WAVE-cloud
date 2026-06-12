import sys
import time

sys.path.append("/usr/local/Ascend/thirdpart/aarch64/acllite")

import numpy as np
from PIL import Image, ImageDraw
from acllite_model import AclLiteModel
from acllite_resource import AclLiteResource


MODEL = "/root/wave_yolov5_poc/models/yolov5n.om"
IMAGE = "/root/wave_yolov5_poc/images/bus.jpg"
OUT = "/root/wave_yolov5_poc/results/bus_detect.jpg"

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


def iou(box, boxes):
    x1 = np.maximum(box[0], boxes[:, 0])
    y1 = np.maximum(box[1], boxes[:, 1])
    x2 = np.minimum(box[2], boxes[:, 2])
    y2 = np.minimum(box[3], boxes[:, 3])
    inter = np.maximum(0, x2 - x1) * np.maximum(0, y2 - y1)
    area1 = (box[2] - box[0]) * (box[3] - box[1])
    area2 = (boxes[:, 2] - boxes[:, 0]) * (boxes[:, 3] - boxes[:, 1])
    return inter / (area1 + area2 - inter + 1e-9)


def nms(det, iou_thres=0.45):
    keep = []
    for cls in np.unique(det[:, 5]):
        d = det[det[:, 5] == cls]
        order = np.argsort(-d[:, 4])
        d = d[order]
        while len(d):
            keep.append(d[0])
            if len(d) == 1:
                break
            d = d[1:][iou(d[0, :4], d[1:, :4]) < iou_thres]
    return np.array(keep) if keep else np.empty((0, 6), dtype=np.float32)


def postprocess(pred, r, dw, dh, conf_thres=0.25):
    pred = pred.astype(np.float32)[0]
    obj = pred[:, 4:5]
    cls_scores = pred[:, 5:] * obj
    cls = cls_scores.argmax(axis=1)
    conf = cls_scores.max(axis=1)
    mask = conf > conf_thres
    pred, conf, cls = pred[mask], conf[mask], cls[mask]
    if len(pred) == 0:
        return np.empty((0, 6), dtype=np.float32)

    xywh = pred[:, :4]
    boxes = np.empty_like(xywh)
    boxes[:, 0] = xywh[:, 0] - xywh[:, 2] / 2
    boxes[:, 1] = xywh[:, 1] - xywh[:, 3] / 2
    boxes[:, 2] = xywh[:, 0] + xywh[:, 2] / 2
    boxes[:, 3] = xywh[:, 1] + xywh[:, 3] / 2
    boxes[:, [0, 2]] = (boxes[:, [0, 2]] - dw) / r
    boxes[:, [1, 3]] = (boxes[:, [1, 3]] - dh) / r
    det = np.concatenate([boxes, conf[:, None], cls[:, None].astype(np.float32)], axis=1)
    return nms(det)


def main():
    resource = AclLiteResource()
    resource.init()
    model = AclLiteModel(MODEL)

    im0 = Image.open(IMAGE).convert("RGB")
    im, r, dw, dh = letterbox(im0)
    arr = np.asarray(im).astype(np.float16) / np.float16(255.0)
    arr = arr.transpose(2, 0, 1)[None]

    for _ in range(5):
        model.execute([arr])
    start = time.perf_counter()
    out = model.execute([arr])[0]
    infer_ms = (time.perf_counter() - start) * 1000.0

    det = postprocess(out, r, dw, dh)
    print("infer_ms", infer_ms)
    print("detections", len(det))
    draw = ImageDraw.Draw(im0)
    for x1, y1, x2, y2, conf, cls in sorted(det.tolist(), key=lambda x: -x[4]):
        cls_i = int(cls)
        print(f"{NAMES[cls_i]} {conf:.3f} [{x1:.1f}, {y1:.1f}, {x2:.1f}, {y2:.1f}]")
        draw.rectangle([x1, y1, x2, y2], outline="red", width=3)
        draw.text((x1, max(0, y1 - 12)), f"{NAMES[cls_i]} {conf:.2f}", fill="red")

    import os
    os.makedirs("/root/wave_yolov5_poc/results", exist_ok=True)
    im0.save(OUT)
    print("saved", OUT)

    model.destroy()
    del resource


if __name__ == "__main__":
    main()
