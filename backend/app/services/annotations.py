"""标注结果的统一落库入口。

导出（JSON / COCO / XML）只读 ``AnnotationTask.annotation_json``，因此每个写入该
列的路径都必须生成同一种 Label-Studio 风格文档。此前上传(掩膜)、save_annotations
三条链路各自拼一遍 dict，容易在坐标语义上走偏（有的写像素、有的写百分比），
这里把文档形状与 upsert 收敛到一处。
"""

from __future__ import annotations

import json
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db_models import AnnotationTask


def build_annotation_document(
    image_id: str,
    width: Any,
    height: Any,
    result: list[dict[str, Any]],
) -> str:
    """把 shape 列表序列化成导出器认识的 Label-Studio 风格文档。"""
    return json.dumps(
        {
            "version": 1,
            "image_id": image_id,
            "width": int(width or 0),
            "height": int(height or 0),
            "result": result,
        },
        ensure_ascii=False,
    )


def rectangle_label(
    label: Any, x1: float, y1: float, x2: float, y2: float, **extra: Any
) -> dict[str, Any]:
    """像素坐标的矩形 shape（x1/y1/x2/y2）。

    刻意使用像素 x1/y1/x2/y2 而非 x/y/width/height：导出构建器对后者有一个
    “四值都 ≤100 就当百分比”的启发式，像素框会被误判；前者的归一化判断要求
    四值都落在 [0,1]，>1px 的框因此无歧义。
    """
    value: dict[str, Any] = {
        "label": str(label or "object"),
        "x1": round(float(x1), 2),
        "y1": round(float(y1), 2),
        "x2": round(float(x2), 2),
        "y2": round(float(y2), 2),
    }
    value.update(extra)
    return {"type": "rectanglelabels", "value": value}


def upsert_annotation(
    db: Session,
    *,
    dataset_id: str,
    image_id: str,
    width: Any,
    height: Any,
    result: list[dict[str, Any]],
    create_status: str = "in_progress",
) -> AnnotationTask:
    """把 ``result`` 写入该图的 AnnotationTask，不存在则新建。

    事务由调用方负责（commit / rollback），批量场景只提交一次。
    """
    task = db.scalar(
        select(AnnotationTask).where(AnnotationTask.image_id == image_id)
    )
    if task is None:
        task = AnnotationTask(
            dataset_id=dataset_id, image_id=image_id, status=create_status
        )
        db.add(task)
        db.flush()
    task.annotation_json = build_annotation_document(image_id, width, height, result)
    task.status = "completed"
    return task
