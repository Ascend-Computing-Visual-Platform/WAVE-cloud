from __future__ import annotations

from io import BytesIO
import zipfile
import xml.etree.ElementTree as ET

from app.routers.datasets import _build_pascal_voc_zip


def test_pascal_voc_zip_exports_completed_polygon_as_bbox() -> None:
    items = [
        {
            "image_id": "img-1",
            "filename": "drone 001.jpg",
            "status": "completed",
            "annotations": {
                "version": 1,
                "width": 1280,
                "height": 720,
                "result": [
                    {
                        "type": "polygonlabels",
                        "value": {
                            "polygonlabels": ["drone"],
                            "closed": True,
                            "points": [
                                [25.0, 50.0],
                                [50.0, 50.0],
                                [50.0, 75.0],
                                [25.0, 75.0],
                            ],
                        },
                    }
                ],
            },
        },
        {
            "image_id": "img-draft",
            "filename": "draft.jpg",
            "status": "in_progress",
            "annotations": {
                "version": 1,
                "draft": True,
                "width": 640,
                "height": 480,
                "result": [],
            },
        },
    ]

    archive_bytes = _build_pascal_voc_zip(items)
    with zipfile.ZipFile(BytesIO(archive_bytes)) as archive:
        assert archive.namelist() == ["Annotations/drone_001.xml"]
        root = ET.fromstring(archive.read("Annotations/drone_001.xml"))

    assert root.findtext("filename") == "drone 001.jpg"
    assert root.findtext("size/width") == "1280"
    assert root.findtext("size/height") == "720"
    assert root.findtext("object/name") == "drone"
    assert root.findtext("object/bndbox/xmin") == "320"
    assert root.findtext("object/bndbox/ymin") == "360"
    assert root.findtext("object/bndbox/xmax") == "640"
    assert root.findtext("object/bndbox/ymax") == "540"


def test_pascal_voc_zip_exports_label_studio_rectangle() -> None:
    items = [
        {
            "image_id": "img-2",
            "filename": "rectangle.jpg",
            "status": "completed",
            "annotations": {
                "version": 1,
                "width": 1000,
                "height": 500,
                "result": [
                    {
                        "type": "rectanglelabels",
                        "value": {
                            "rectanglelabels": ["drone"],
                            "x": 10,
                            "y": 20,
                            "width": 30,
                            "height": 40,
                        },
                    }
                ],
            },
        }
    ]

    archive_bytes = _build_pascal_voc_zip(items)
    with zipfile.ZipFile(BytesIO(archive_bytes)) as archive:
        root = ET.fromstring(archive.read("Annotations/rectangle.xml"))

    assert root.findtext("object/name") == "drone"
    assert root.findtext("object/bndbox/xmin") == "100"
    assert root.findtext("object/bndbox/ymin") == "100"
    assert root.findtext("object/bndbox/xmax") == "400"
    assert root.findtext("object/bndbox/ymax") == "300"
