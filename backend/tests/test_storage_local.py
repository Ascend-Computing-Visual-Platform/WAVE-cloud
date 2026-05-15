from __future__ import annotations

from pathlib import Path

import pytest

from app.config import get_settings
from app.storage_local import local_path_for_key, new_storage_key


def test_local_path_for_key_prevents_traversal() -> None:
    with pytest.raises(ValueError, match="invalid storage key"):
        local_path_for_key("../../../etc/passwd")


def test_local_path_for_key_stays_under_data_dir() -> None:
    settings = get_settings()
    base = Path(settings.data_dir).resolve()
    resolved = local_path_for_key("datasets/sample.jpg")
    assert resolved.is_relative_to(base)


def test_new_storage_key_format() -> None:
    key = new_storage_key("datasets", "my photo.png")
    assert key.startswith("datasets/")
    assert "myphoto.png" in key or "my_photo.png" in key or "my" in key
